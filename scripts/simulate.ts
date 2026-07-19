/**
 * 오프라인 협상 데모 (키 불필요) — buyer(nextMove) ↔ seller(엔진) 2-phase.
 *   npx tsx scripts/simulate.ts   또는   npm run simulate
 *
 * Phase 1: 개인 판매자와 협상해 경쟁가 확보
 * Phase 2: 그 경쟁가를 레버리지로 딜러 3곳과 협상 → OTD 랭킹
 */
import { computeAnchor, BENCHMARKS } from "../src/core/index";
import { DEMO_SPEC } from "../src/demo/canonical";
import { simulateNegotiation, SELLER_PRESETS } from "../src/seller/index";

const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS);
console.log(
  `\nPricing Anchor — 공정가 $${anchor.market.fair} / 목표 OTD ≤$${anchor.target_otd} / red-flag <$${anchor.red_flag_low}\n`
);

// Phase 1 — 개인 판매자 (수수료 없음, 현금에 크게 반응)
const priv = simulateNegotiation(SELLER_PRESETS.motivated_private!, anchor, {
  best_competitor: null,
  payment: "cash",
});
const competitor = priv.final_otd;
console.log(
  `Phase 1 — 개인 판매자 최종 OTD $${competitor} (오프닝 $${priv.opening_otd}) → 레버리지로 사용\n`
);

// Phase 2 — 딜러들에게 개인 판매자 가격을 레버리지
const dealerKeys = ["firm", "lowball_hidden_fees", "upseller"] as const;
const rows = [
  { cfg: SELLER_PRESETS.motivated_private!, r: priv },
  ...dealerKeys.map((k) => ({
    cfg: SELLER_PRESETS[k]!,
    r: simulateNegotiation(SELLER_PRESETS[k]!, anchor, {
      best_competitor: competitor,
      payment: "cash",
    }),
  })),
];

rows.sort((a, b) => a.r.final_otd - b.r.final_otd);

console.log("Phase 2 — OTD 랭킹 (레버리지 협상 후)\n");
console.table(
  rows.map(({ cfg, r }) => ({
    판매자: cfg.display_name,
    오프닝: `$${r.opening_otd}`,
    최종OTD: `$${r.final_otd}`,
    변동: r.moved ? `↓ $${r.opening_otd - r.final_otd}` : "-",
    결과: r.outcome,
    라운드: r.turns.length,
  }))
);

const best = rows[0]!;
const worst = rows[rows.length - 1]!;
console.log(
  `\n추천: ${best.cfg.display_name} — OTD $${best.r.final_otd}` +
    `  (최고 견적 대비 $${worst.r.final_otd - best.r.final_otd} 절감)\n`
);
