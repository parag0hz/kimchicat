import type { LineItems } from "./types";

/** add_ons 가격 합 */
export function sumAddOns(items: LineItems): number {
  return items.add_ons.reduce((sum, a) => sum + a.price, 0);
}

/**
 * out-the-door 총액 = vehicle_price + doc_fee + add_ons + warranty + taxes_est + other_fees.
 * 모든 견적 비교의 기준 (killer feature: 스티커가 아닌 총액으로 정규화).
 */
export function otdTotal(items: LineItems): number {
  return (
    items.vehicle_price +
    items.doc_fee +
    sumAddOns(items) +
    items.warranty +
    items.taxes_est +
    items.other_fees
  );
}

/**
 * red-flag용 수수료 합 = doc_fee + add_ons + other_fees.
 * warranty·taxes는 "수수료"가 아니므로 제외 (문서 05).
 */
export function feeTotal(items: LineItems): number {
  return items.doc_fee + sumAddOns(items) + items.other_fees;
}

/** (otd - fair) / fair — 시장가 대비 비율 (숫자) */
export function vsMarketRatio(otd: number, fair: number): number {
  return (otd - fair) / fair;
}

/** "+15%" / "-3%" 표시 문자열 */
export function vsMarketLabel(otd: number, fair: number): string {
  const pct = Math.round(vsMarketRatio(otd, fair) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}
