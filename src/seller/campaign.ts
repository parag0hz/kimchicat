import type { PricingAnchor, JobSpec, Quote, SellerConfig, LineItems } from "@/core";
import { normalizeQuote } from "@/core";
import { simulateNegotiation, type SimResult } from "./simulate";
import { SELLER_PRESETS } from "./presets";

export interface CampaignRow {
  cfg: SellerConfig;
  sim: SimResult;
  quote: Quote; // OTD 정규화 + red_flags 반영
}

export interface CampaignResult {
  rows: CampaignRow[]; // OTD 오름차순
  competitor: number; // Phase 1에서 확보한 경쟁 OTD
}

const ORDER = ["motivated_private", "firm", "lowball_hidden_fees", "upseller"] as const;

const ZERO_ITEMS: LineItems = {
  vehicle_price: 0,
  doc_fee: 0,
  add_ons: [],
  warranty: 0,
  taxes_est: 0,
  other_fees: 0,
};

/**
 * 2-phase 오프라인 협상 캠페인 (키 불필요, 결정론).
 * Phase 1: 개인 판매자로 경쟁가 확보 → Phase 2: 딜러들에게 레버리지.
 * anchor/spec을 받아 어떤 (벤치마크된) 차종에도 동작한다.
 */
export function runCampaign(anchor: PricingAnchor, spec: JobSpec): CampaignResult {
  const priv = simulateNegotiation(SELLER_PRESETS.motivated_private!, anchor, {
    best_competitor: null,
    payment: spec.payment,
  });
  const competitor = priv.final_otd;

  const rows: CampaignRow[] = ORDER.map((k) => {
    const cfg = SELLER_PRESETS[k]!;
    const sim =
      k === "motivated_private"
        ? priv
        : simulateNegotiation(cfg, anchor, {
            best_competitor: competitor,
            payment: spec.payment,
          });
    const last = sim.turns[sim.turns.length - 1]?.seller;
    const line_items = last?.line_items ?? ZERO_ITEMS;
    const base: Quote = {
      quote_id: "q_" + cfg.seller_id,
      seller_id: cfg.seller_id,
      spec_id: spec.spec_id,
      line_items,
      otd_total: 0,
      estimate_type: "firm",
      call_outcome: sim.outcome,
    };
    return { cfg, sim, quote: normalizeQuote(base, anchor, spec) };
  });

  rows.sort((a, b) => a.quote.otd_total - b.quote.otd_total);
  return { rows, competitor };
}
