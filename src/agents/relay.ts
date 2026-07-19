import type { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import type { JobSpec } from "@/core";
import { handleToolCall } from "@/mcp";
import { saveCall } from "@/store";
import { openConversation, type Conversation } from "./session";
import {
  buildBuyerPrompt,
  buildBuyerFirstMessage,
  buyerClientTools,
  type SellerPersona,
} from "./prompts";

/** buyer 에이전트 생성 (확정 spec 주입 + MCP client tools 부착) */
export async function provisionBuyer(
  client: ElevenLabsClient,
  spec: JobSpec
): Promise<string> {
  const a = await client.conversationalAi.agents.create({
    name: "Negotiator buyer",
    conversationConfig: {
      agent: {
        firstMessage: buildBuyerFirstMessage(spec),
        language: "en",
        prompt: { prompt: buildBuyerPrompt(spec), tools: buyerClientTools() as never },
      },
    },
  });
  return a.agentId;
}

/** seller 카운터 에이전트 생성 (페르소나 프롬프트) */
export async function provisionSeller(
  client: ElevenLabsClient,
  persona: SellerPersona
): Promise<string> {
  const a = await client.conversationalAi.agents.create({
    name: `Seller: ${persona.name}`,
    conversationConfig: {
      agent: { firstMessage: "", language: "en", prompt: { prompt: persona.prompt } },
    },
  });
  return a.agentId;
}

export async function deleteAgents(client: ElevenLabsClient, ids: string[]): Promise<void> {
  for (const id of ids) {
    try {
      await client.conversationalAi.agents.delete(id);
    } catch {
      /* noop */
    }
  }
}

export interface RelayTurn {
  role: "buyer" | "seller";
  text: string;
}

export interface RelayResult {
  sellerLabel: string;
  transcript: RelayTurn[];
  turns: number;
  outcome: "closed" | "callback";
}

export interface RunRelayOptions {
  buyerAgentId: string;
  sellerAgentId: string;
  sessionId: string;
  apiKey: string;
  sellerLabel: string;
  maxTurns?: number;
  timeoutMs?: number;
  onTurn?: (turn: RelayTurn) => void;
  onTool?: (line: string) => void;
}

/**
 * 한 통화 = buyer 에이전트 ↔ seller 에이전트를 text-only로 브리지.
 * buyer의 client tool 콜은 handleToolCall(session)로 처리(구조화 견적 로깅).
 * max-turn/타임아웃 가드로 항상 구조화 종료.
 */
export function runRelay(opts: RunRelayOptions): Promise<RelayResult> {
  const MAX = opts.maxTurns ?? 12;
  const TIMEOUT = opts.timeoutMs ?? 70000;

  const sellerSlug =
    opts.sellerLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") ||
    "dealer";

  return new Promise((resolve) => {
    const transcript: RelayTurn[] = [];
    let turns = 0;
    let sellerReady = false;
    let done = false;
    let outcome: RelayResult["outcome"] = "callback";
    let buyer: Conversation | undefined;

    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(sellerGate);
      buyer?.close();
      seller.close();
      // 전사 영속화 (리로드에도 유지, 리포트 근거) — seller_id는 로깅된 견적과 동일 slug
      saveCall(opts.sessionId, {
        seller_id: sellerSlug,
        label: opts.sellerLabel,
        turns: transcript,
        outcome,
      });
      resolve({ sellerLabel: opts.sellerLabel, transcript, turns, outcome });
    };
    const timer = setTimeout(finish, TIMEOUT);

    const record = (t: RelayTurn) => {
      transcript.push(t);
      opts.onTurn?.(t);
    };

    // seller 세션을 먼저 연결하고, 준비되면 buyer를 연다 (동시 open 레이스 제거).
    const seller = openConversation(opts.sellerAgentId, opts.apiKey, {
      onReady: () => {
        sellerReady = true;
        openBuyer();
      },
      onAgentText: (t) => {
        if (!t.trim()) return;
        turns++;
        record({ role: "seller", text: t });
        if (turns >= MAX) return finish();
        buyer?.sendUser(t);
      },
      onError: (m) => opts.onTool?.(`[seller err] ${m}`),
    });

    // seller가 제때 준비 안 되면 실패 처리 (campaign 재시도가 새로 붙음)
    const sellerGate = setTimeout(() => {
      if (!sellerReady) finish();
    }, 20000);

    function openBuyer() {
      buyer = openConversation(opts.buyerAgentId, opts.apiKey, {
        onAgentText: (t) => {
          if (!t.trim()) return;
          turns++;
          record({ role: "buyer", text: t });
          if (turns >= MAX) return finish();
          if (turns > 4 && /\b(follow up|confirm with|we'll take it|deal|great, thank)\b/i.test(t)) {
            outcome = "closed";
            setTimeout(finish, 1200);
          }
          seller.sendUser(t);
        },
        onToolCall: (c) => {
          // 통화별 seller 신원 주입 (에이전트가 seller_name을 빠뜨려도 견적이 안 섞이게)
          let params = c.parameters;
          if (c.toolName === "log_quote") params = { ...c.parameters, seller_id: sellerSlug };
          else if (c.toolName === "get_competing_best")
            params = { ...c.parameters, exclude_seller_id: sellerSlug };

          const out = handleToolCall(opts.sessionId, c.toolName, params);
          opts.onTool?.(`${c.toolName} → ${out.result}`);
          if (c.expectsResponse) buyer?.sendToolResult(c.toolCallId, out.result, out.isError);
        },
        onError: (m) => opts.onTool?.(`[buyer err] ${m}`),
      });
    }
  });
}
