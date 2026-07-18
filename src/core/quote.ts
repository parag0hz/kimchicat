import type { Quote, PricingAnchor, JobSpec } from "./types";
import { otdTotal, vsMarketLabel } from "./otd";
import { detectRedFlags } from "./redflags";

/**
 * 견적을 OTD 정규화: otd_total·vs_market·red_flags를 계산해 채운 새 Quote 반환.
 * (원본 불변 — 순수 함수)
 */
export function normalizeQuote(
  quote: Quote,
  anchor: PricingAnchor,
  spec?: JobSpec
): Quote {
  const otd_total = otdTotal(quote.line_items);
  const withOtd: Quote = { ...quote, otd_total };
  return {
    ...withOtd,
    vs_market: vsMarketLabel(otd_total, anchor.market.fair),
    red_flags: detectRedFlags(withOtd, anchor, { spec }),
  };
}

/** OTD 오름차순 정렬된 quote_id 배열 (최저가부터 = 추천 순위 기반) */
export function rankByOtd(quotes: Quote[]): string[] {
  return [...quotes]
    .sort((a, b) => a.otd_total - b.otd_total)
    .map((q) => q.quote_id);
}
