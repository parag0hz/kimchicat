/**
 * buyer↔seller 라이브 릴레이 스모크 (PLAN M3 · AG4).
 * 두 ElevenLabs 에이전트(buyer / 강경 딜러)를 text-only로 브리지하고,
 * buyer의 MCP client tool(log_quote 등)을 처리한다. 턴 가드로 구조화 종료.
 *
 *   node --env-file=.env --import tsx scripts/relay-smoke.ts
 */
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { computeAnchor, BENCHMARKS } from "../src/core/index";
import { DEMO_SPEC } from "../src/demo/canonical";
import { createSession, getQuotes } from "../src/store/index";
import { handleToolCall, logQuote } from "../src/mcp/index";
import { openConversation } from "../src/agents/session";

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) {
  console.error("✗ ELEVENLABS_API_KEY 없음");
  process.exit(1);
}
const client = new ElevenLabsClient({ apiKey: KEY });

const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });
const sid = createSession(DEMO_SPEC, anchor).id;
// Phase 1 결과처럼 개인 판매자 경쟁가를 미리 확보(레버리지 소스)
logQuote(sid, { seller_id: "private_seller", vehicle_price: 16400, taxes_est: 1200, call_outcome: "quote" });

const BUYER_PROMPT = `You are an AI buying agent on a phone call with a used-car dealer, negotiating on a customer's behalf.
Be concise: 1-2 sentences per turn. If asked whether you are a robot, honestly say you're an AI calling for a customer. Never invent quotes or competitors.
Target car: 2019 Honda Civic EX (~52k miles), paying cash.
Play:
1) Ask the dealer for their FULL itemized out-the-door price (vehicle price, doc fee, add-ons, tax).
2) As soon as they give numbers, call the log_quote tool with them.
3) Call get_competing_best to see your leverage, and lookup_market_price for fair value.
4) Negotiate DOWN toward the market target: cite the competing out-the-door price and ask them to match; push to drop the doc fee; mention cash. Defend nothing you can't back up.
5) When they reach your target or clearly won't move, CLOSE: restate the final OTD and say you'll confirm with the customer. Then stop.
Do not loop or repeat yourself.`;

const SELLER_PROMPT = `You are a busy used-car dealer taking a phone call. You have one 2019 Honda Civic EX (~52k miles). Brief, confident, 1-2 sentences.
Your opening out-the-door price is $18,300, itemized: vehicle $16,301, doc fee $799, tax $1,200, no add-ons. Always give itemized numbers when asked.
You hold the vehicle price, but the $799 doc fee is negotiable under pressure. If the buyer cites a lower competing out-the-door quote or emphasizes cash, you may drop the doc fee and shave a little — but NEVER go below $17,800 out-the-door. When pushed hard and already at your floor, accept the deal.
Never mention inventory or competitors you don't actually have.`;

// SDK의 client tool 타입은 파라미터를 배열로 요구하나, 인라인 object schema도 API에서 통과(실측).
// 스모크에선 타입을 느슨하게(any) 처리한다.
const clientTool = (
  name: string,
  description: string,
  props: Record<string, string> = {}
): unknown => ({
  type: "client",
  name,
  description,
  expectsResponse: true,
  responseTimeoutSecs: 8,
  parameters: {
    type: "object",
    properties: Object.fromEntries(
      Object.entries(props).map(([k, d]) => [k, { type: "string", description: d }])
    ),
    required: [],
  },
});

async function main() {
  console.log("→ provisioning buyer + seller agents…");
  const buyer = await client.conversationalAi.agents.create({
    name: "Relay buyer",
    conversationConfig: {
      agent: {
        firstMessage:
          "Hi, this is an AI assistant calling for a customer — could you give me the full itemized out-the-door price on your 2019 Honda Civic EX?",
        language: "en",
        prompt: {
          prompt: BUYER_PROMPT,
          tools: [
            clientTool("log_quote", "Log an itemized dealer quote.", {
              seller_name: "dealer name",
              vehicle_price: "vehicle price USD",
              doc_fee: "documentation fee USD",
              addons_total: "sum of add-ons USD",
              taxes_est: "estimated tax USD",
            }),
            clientTool("lookup_market_price", "Get fair market value and target OTD."),
            clientTool("get_competing_best", "Get the lowest competing OTD collected so far."),
          ] as never,
        },
      },
    },
  });
  const seller = await client.conversationalAi.agents.create({
    name: "Relay seller (firm)",
    conversationConfig: {
      agent: { firstMessage: "", language: "en", prompt: { prompt: SELLER_PROMPT } },
    },
  });
  console.log(`✓ buyer=${buyer.agentId} seller=${seller.agentId}`);

  await runRelay(buyer.agentId, seller.agentId);

  for (const id of [buyer.agentId, seller.agentId]) {
    try {
      await client.conversationalAi.agents.delete(id);
    } catch {
      /* noop */
    }
  }
  const quotes = getQuotes(sid).filter((q) => q.seller_id !== "private_seller");
  console.log("\n===== LOGGED DEALER QUOTES =====");
  for (const q of quotes) console.log(` ${q.seller_id}: OTD $${q.otd_total} (${q.vs_market})`);
  console.log(quotes.length ? "\n✅ RELAY: 라이브 통화 + 구조화 견적 로깅 성공" : "\n⚠️ RELAY: 통화는 됐으나 견적 로깅 없음");
}

function runRelay(buyerId: string, sellerId: string): Promise<void> {
  return new Promise((resolve) => {
    const transcript: string[] = [];
    let turns = 0;
    const MAX = 12;
    let sellerReady = false;
    const pending: string[] = [];
    let done = false;

    const finish = (why: string) => {
      if (done) return;
      done = true;
      console.log(`\n— relay end (${why}), ${turns} turns —`);
      buyer.close();
      seller.close();
      resolve();
    };
    const hardStop = setTimeout(() => finish("timeout 70s"), 70000);

    const buyer = openConversation(buyerId, KEY!, {
      onAgentText: (t) => {
        if (!t.trim()) return;
        turns++;
        transcript.push(`BUYER: ${t}`);
        console.log(`\nBUYER: ${t}`);
        if (turns >= MAX) return finish("max turns");
        if (/\b(follow up|confirm with|we'll take it|deal|thank)\b/i.test(t) && turns > 4) {
          setTimeout(() => finish("buyer closed"), 1500);
        }
        if (sellerReady) seller.sendUser(t);
        else pending.push(t);
      },
      onToolCall: (c) => {
        const out = handleToolCall(sid, c.toolName, c.parameters);
        console.log(`  🔧 ${c.toolName}(${JSON.stringify(c.parameters)}) → ${out.result}`);
        if (c.expectsResponse) buyer.sendToolResult(c.toolCallId, out.result, out.isError);
      },
      onError: (m) => console.log(`  [buyer err] ${m}`),
    });

    const seller = openConversation(sellerId, KEY!, {
      onReady: () => {
        sellerReady = true;
        for (const m of pending.splice(0)) seller.sendUser(m);
      },
      onAgentText: (t) => {
        if (!t.trim()) return;
        turns++;
        transcript.push(`SELLER: ${t}`);
        console.log(`\nSELLER: ${t}`);
        if (turns >= MAX) return finish("max turns");
        buyer.sendUser(t);
      },
      onError: (m) => console.log(`  [seller err] ${m}`),
    });

    void hardStop;
  });
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
