import type { SellerConfig } from "@/core";
import type { DealerListing } from "@/calllist";

/**
 * 4종 seller 카운터 에이전트 프리셋 (문서 06 페르소나).
 * reservation_pct = net 판매선(=fair*(1+pct)), opening_pct = 광고 스티커(차량가).
 * lowball은 opening<reservation 이지만 숨긴 강제옵션이 net을 올려 floor를 지킨다.
 *
 * NOTE: 정확한 07 숫자(firm 18,300→17,800 등) 보정은 SE4 후속(정본 D0 기준).
 */
export const SELLER_PRESETS: Record<string, SellerConfig> = {
  firm: {
    seller_id: "dealer_firm",
    display_name: "Firm Motors",
    type: "dealer",
    persona: "firm",
    reservation_pct: -0.05, // 강경하지만 강한 압박엔 fair 살짝 아래까지
    opening_pct: 0.0,
    fee_behavior: { doc_fee: 799, mandatory_addons: [], reveals_fees: "upfront" },
    concession_style: "firm",
    responds_to: { competing_quote: 0.3, cash: 0.2, walk: 0.5 },
  },
  lowball_hidden_fees: {
    seller_id: "dealer_lowball",
    display_name: "Sunrise Auto",
    type: "dealer",
    persona: "lowball_hidden_fees",
    reservation_pct: -0.03,
    opening_pct: -0.07, // 매력적 스티커(teaser)
    fee_behavior: {
      doc_fee: 899,
      mandatory_addons: [
        { name: "nitrogen_tires", price: 199 },
        { name: "vin_etching", price: 399 },
        { name: "paint_protection", price: 1500 },
      ], // 합 2,098 (07 강제옵션)
      reveals_fees: "late",
    },
    concession_style: "resists_then_folds",
    responds_to: { competing_quote: 0.3, cash: 0.2, walk: 0.5 },
  },
  upseller: {
    seller_id: "dealer_upseller",
    display_name: "Peak Auto Group",
    type: "dealer",
    persona: "upseller",
    reservation_pct: -0.04,
    opening_pct: 0.0,
    fee_behavior: { doc_fee: 699, mandatory_addons: [], reveals_fees: "upfront" },
    concession_style: "flexible",
    responds_to: { competing_quote: 0.3, cash: 0.25, walk: 0.4 },
  },
  motivated_private: {
    seller_id: "private_seller",
    display_name: "Private Seller (motivated)",
    type: "private",
    persona: "motivated_private",
    reservation_pct: -0.09, // 급매 → 크게 내려감
    opening_pct: -0.04,
    fee_behavior: { doc_fee: 0, mandatory_addons: [], reveals_fees: "upfront" }, // 수수료 없음
    concession_style: "flexible",
    responds_to: { competing_quote: 0.6, cash: 0.5, walk: 0.4 }, // 현금·경쟁에 크게 반응
  },
};

/** 데모용 순서 (딜러 3 + 개인 1) */
export const PRESET_ORDER = [
  "firm",
  "lowball_hidden_fees",
  "upseller",
  "motivated_private",
] as const;

/** 실제 딜러 리스팅 → seller_config (프리셋의 페르소나/로직 + 리스팅 신원) */
export function dealerToSeller(
  listing: DealerListing,
  preset: SellerConfig
): SellerConfig {
  return {
    ...preset,
    seller_id: listing.seller_id,
    display_name: listing.display_name,
    type: "dealer",
  };
}

/** 딜러 리스팅 배열에 딜러 프리셋(개인 제외)을 라운드로빈 배정 */
export function assignPersonas(listings: DealerListing[]): SellerConfig[] {
  const dealerPresets = ["firm", "lowball_hidden_fees", "upseller"].map(
    (k) => SELLER_PRESETS[k]!
  );
  return listings.map((l, i) =>
    dealerToSeller(l, dealerPresets[i % dealerPresets.length]!)
  );
}
