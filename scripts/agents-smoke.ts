/**
 * ElevenLabs Agents 스모크 스파이크 (PLAN M0 · AG8).
 * buyer 에이전트 생성 → text-only WebSocket 연결 → 텍스트 1왕복 → client tool 콜 처리.
 * 음성/오디오 없이(text_only) 진행 → 무료 티어에서도 검증 가능.
 *
 *   node --env-file=.env --import tsx scripts/agents-smoke.ts
 */
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import WebSocket from "ws";

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) {
  console.error("✗ ELEVENLABS_API_KEY 없음 (.env)");
  process.exit(1);
}

const client = new ElevenLabsClient({ apiKey: KEY });

const BUYER_PROMPT = `You are an AI buying agent calling a used-car dealer on behalf of a customer.
Be brief and businesslike. If asked whether you are a robot, honestly say you are an AI calling on the customer's behalf.
Your job: get an itemized out-the-door (OTD) quote for a 2019 Honda Civic EX (~52k miles).
As your FIRST action, call the log_intent tool with {vehicle:"2019 Honda Civic EX", note:"smoke test"} to log the call, then greet the dealer.`;

async function main() {
  console.log("→ Creating buyer agent…");
  const created = await client.conversationalAi.agents.create({
    name: "Negotiator smoke buyer",
    conversationConfig: {
      agent: {
        firstMessage:
          "Hi, this is an AI assistant calling for a customer — do you have a 2019 Honda Civic EX in stock?",
        language: "en",
        prompt: {
          prompt: BUYER_PROMPT,
          // llm omitted → account default
          tools: [
            {
              type: "client",
              name: "log_intent",
              description: "Log the buyer's intent at the start of the call.",
              parameters: {
                type: "object",
                properties: {
                  vehicle: { type: "string", description: "Vehicle spec, e.g. 2019 Honda Civic EX" },
                  note: { type: "string", description: "Short note about the call" },
                },
                required: ["vehicle"],
              },
              expectsResponse: false,
            },
          ],
        },
      },
    },
  });
  const agentId = created.agentId;
  console.log(`✓ agent created: ${agentId}`);

  await new Promise<void>((resolve) => {
    const url = `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${agentId}`;
    const ws = new WebSocket(url, { headers: { "xi-api-key": KEY } });

    let agentTurns = 0;
    let toolCalled = false;
    let done = false;

    const finish = (ok: boolean, why: string) => {
      if (done) return;
      done = true;
      console.log(ok ? `\n✅ SMOKE PASS — ${why}` : `\n❌ SMOKE FAIL — ${why}`);
      try {
        ws.close();
      } catch {
        /* noop */
      }
      resolve();
    };

    const hardTimeout = setTimeout(() => finish(false, "20s 타임아웃 (응답 없음)"), 20000);

    ws.on("open", () => {
      console.log("→ WS open, sending text-only init…");
      ws.send(
        JSON.stringify({
          type: "conversation_initiation_client_data",
          conversation_config_override: { conversation: { text_only: true } },
        })
      );
    });

    ws.on("message", (raw: WebSocket.RawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      switch (msg.type) {
        case "conversation_initiation_metadata":
          console.log("→ conversation started (text-only)");
          break;
        case "ping": {
          const ev = (msg.ping_event as { event_id: number }) ?? { event_id: 0 };
          ws.send(JSON.stringify({ type: "pong", event_id: ev.event_id }));
          break;
        }
        case "agent_response": {
          const t = (msg.agent_response_event as { agent_response: string })?.agent_response ?? "";
          agentTurns += 1;
          console.log(`\nAGENT[${agentTurns}]: ${t}`);
          if (agentTurns === 1) {
            const q = "What's your best itemized out-the-door price on it? Include any doc fee and add-ons.";
            console.log(`\nBUYER→ ${q}`);
            ws.send(JSON.stringify({ type: "user_message", text: q }));
          } else {
            finish(true, `text 왕복 ${agentTurns}턴${toolCalled ? " + client tool 콜" : ""}`);
          }
          break;
        }
        case "client_tool_call": {
          const c = msg.client_tool_call as {
            tool_name: string;
            tool_call_id: string;
            parameters: unknown;
          };
          toolCalled = true;
          console.log(`\n🔧 TOOL CALL: ${c.tool_name}(${JSON.stringify(c.parameters)})`);
          ws.send(
            JSON.stringify({
              type: "client_tool_result",
              tool_call_id: c.tool_call_id,
              result: "logged",
              is_error: false,
            })
          );
          break;
        }
        default:
          break;
      }
    });

    ws.on("error", (e) => {
      clearTimeout(hardTimeout);
      finish(false, `WS error: ${e instanceof Error ? e.message : String(e)}`);
    });
    ws.on("close", () => clearTimeout(hardTimeout));
  });

  // 정리: 스모크 에이전트 삭제
  try {
    await client.conversationalAi.agents.delete(agentId);
    console.log(`→ cleaned up agent ${agentId}`);
  } catch {
    console.log(`(agent ${agentId} 삭제 실패 — 대시보드에서 정리 가능)`);
  }
}

main().catch((e) => {
  console.error("✗ error:", e instanceof Error ? e.message : e);
  process.exit(1);
});
