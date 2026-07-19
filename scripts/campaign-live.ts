/**
 * 라이브 캠페인 (PLAN M3 · RH3): 3+ 스타일 딜러에게 순차 라이브 통화.
 * firm / lowball / upseller 3종 ElevenLabs 딜러에게 buyer 에이전트가 통화 →
 * 통화 중 견적 로깅 + 누적 레버리지 → 최종 OTD 랭킹 리포트.
 * 순차 실행이라 동시성 2세션(무료 티어 OK).
 *
 *   node --env-file=.env --import tsx scripts/campaign-live.ts
 */
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { computeAnchor, BENCHMARKS } from "../src/core/index";
import { DEMO_SPEC } from "../src/demo/canonical";
import { createSession, getQuotes } from "../src/store/index";
import { logQuote } from "../src/mcp/index";
import {
  provisionBuyer,
  provisionSeller,
  deleteAgents,
  runRelay,
  buildSellerPersonas,
} from "../src/agents/index";

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) {
  console.error("✗ ELEVENLABS_API_KEY 없음");
  process.exit(1);
}
const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

async function main() {
  const client = new ElevenLabsClient({ apiKey: KEY });
  const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });
  const sid = createSession(DEMO_SPEC, anchor).id;
  // Phase 1: 개인 판매자 경쟁가 확보 (레버리지 소스)
  logQuote(sid, { seller_id: "private_seller", vehicle_price: 16400, taxes_est: 1200, call_outcome: "quote" });

  console.log("→ provisioning buyer + 3 sellers…");
  const buyerId = await provisionBuyer(client, DEMO_SPEC);
  const personas = buildSellerPersonas(DEMO_SPEC, anchor);
  const sellers = await Promise.all(
    personas.map(async (p) => ({ persona: p, id: await provisionSeller(client, p) }))
  );
  const allAgentIds = [buyerId, ...sellers.map((s) => s.id)];
  console.log(`✓ buyer + ${sellers.length} sellers ready\n`);

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const call = (s: (typeof sellers)[number]) =>
    runRelay({
      buyerAgentId: buyerId,
      sellerAgentId: s.id,
      sessionId: sid,
      apiKey: KEY!,
      sellerLabel: s.persona.name,
      maxTurns: 14,
      onTurn: (t) => console.log(`${t.role === "buyer" ? "BUYER " : "SELLER"}: ${t.text}`),
      onTool: (l) => console.log(`  🔧 ${l}`),
    });

  try {
    for (const s of sellers) {
      console.log(`\n════════ CALL: ${s.persona.name} (${s.persona.key}) ════════`);
      const before = getQuotes(sid).length;
      let res = await call(s);
      if (getQuotes(sid).length === before) {
        console.log("  (견적 미로깅 — 재시도)");
        await sleep(6000);
        res = await call(s);
      }
      const logged = getQuotes(sid).length - before;
      console.log(`  — ${res.outcome}, ${res.turns} turns, ${logged} quote(s) logged —`);
      await sleep(8000); // 세션 정리 여유 (동시성)
    }
  } finally {
    await deleteAgents(client, allAgentIds);
  }

  // ── 리포트: 세션에 로깅된 견적으로 랭킹 ──
  const quotes = getQuotes(sid);
  const bySeller = new Map<string, { first: number; last: number; vs: string; flags: number }>();
  for (const q of quotes) {
    const e = bySeller.get(q.seller_id);
    if (!e) bySeller.set(q.seller_id, { first: q.otd_total, last: q.otd_total, vs: q.vs_market ?? "", flags: (q.red_flags ?? []).length });
    else {
      e.last = q.otd_total;
      e.vs = q.vs_market ?? e.vs;
      e.flags = (q.red_flags ?? []).length;
    }
  }
  const rows = [...bySeller.entries()]
    .map(([seller, e]) => ({ seller, ...e, moved: e.first - e.last }))
    .sort((a, b) => a.last - b.last);

  console.log("\n\n═══════════ LIVE CAMPAIGN REPORT ═══════════");
  console.log(`Market fair ${usd(anchor.market.fair)} · target ${usd(anchor.target_otd)}\n`);
  for (const r of rows) {
    const mv = r.moved > 0 ? ` (↓${usd(r.moved)} in call)` : "";
    const fl = r.flags ? " ⚑" : "";
    console.log(` ${r.seller.padEnd(16)} OTD ${usd(r.last)} ${r.vs}${mv}${fl}`);
  }
  const best = rows[0];
  const worst = rows[rows.length - 1];
  if (best && worst) {
    console.log(`\n추천: ${best.seller} — ${usd(best.last)} (최고 견적 대비 ${usd(worst.last - best.last)} 절감)`);
  }
  const dealerCalls = rows.filter((r) => r.seller !== "private_seller").length;
  const anyMoved = rows.some((r) => r.moved > 0);
  console.log(
    `\n${dealerCalls >= 3 && anyMoved ? "✅" : "⚠️"} 라이브 통화 ${dealerCalls}건${anyMoved ? " + 통화 중 가격 변동" : ""}`
  );
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
