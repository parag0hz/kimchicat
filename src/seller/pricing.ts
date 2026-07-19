import type { SellerConfig, PricingAnchor, LineItems, AddOn } from "@/core";

/** 데모용 세금율 (차량가 기준 근사). 세금은 통과금액 → net-to-seller에서 제외. */
export const DEMO_TAX_RATE = 0.072;

export function estimateTaxes(vehiclePrice: number, rate = DEMO_TAX_RATE): number {
  return Math.round(vehiclePrice * rate);
}

/** seller가 실제로 손에 쥐는 금액 = OTD − 세금 (SE2 핵심 정의) */
export function netToSeller(otd: number, taxes: number): number {
  return otd - taxes;
}

/** 최저 net 판매선 = fair*(1+reservation_pct). 이 밑으론 절대 안 팜(가드). */
export function reservationNet(config: SellerConfig, anchor: PricingAnchor): number {
  return Math.round(anchor.market.fair * (1 + config.reservation_pct));
}

/** 첫 제안 차량가 = fair*(1+opening_pct) */
export function openingVehiclePrice(
  config: SellerConfig,
  anchor: PricingAnchor
): number {
  return Math.round(anchor.market.fair * (1 + config.opening_pct));
}

/** 공개 상태·제거 반영한 line_items 조립 */
export function buildLineItems(
  config: SellerConfig,
  vehiclePrice: number,
  revealed: boolean,
  droppedFees: string[] = []
): LineItems {
  const dropped = new Set(droppedFees);
  const doc_fee = dropped.has("doc_fee") ? 0 : config.fee_behavior.doc_fee;
  const add_ons: AddOn[] = revealed
    ? config.fee_behavior.mandatory_addons.filter((a) => !dropped.has(a.name))
    : [];
  return {
    vehicle_price: vehiclePrice,
    doc_fee,
    add_ons,
    warranty: 0,
    taxes_est: estimateTaxes(vehiclePrice),
    other_fees: 0,
  };
}

/**
 * net 바닥(reservationNet)을 지키도록 차량가를 clamp.
 * 주어진 line_items(세금·수수료 포함)에서 net = OTD − 세금이 floor 밑이면,
 * 차량가를 올려 floor에 맞춘 새 차량가를 반환.
 */
export function clampVehicleToFloor(
  vehiclePrice: number,
  config: SellerConfig,
  anchor: PricingAnchor,
  revealed: boolean,
  droppedFees: string[]
): number {
  const floorNet = reservationNet(config, anchor);
  const li = buildLineItems(config, vehiclePrice, revealed, droppedFees);
  const otd = otdOf(li);
  const net = netToSeller(otd, li.taxes_est);
  if (net >= floorNet) return vehiclePrice;
  // 부족분만큼 차량가를 올려 floor 충족 (세금은 차값에 비례하므로 근사 보정 후 재확인)
  let vp = vehiclePrice + (floorNet - net);
  // 세금 증가로 net이 다시 어긋날 수 있어 한 번 더 보정
  const li2 = buildLineItems(config, vp, revealed, droppedFees);
  const net2 = netToSeller(otdOf(li2), li2.taxes_est);
  if (net2 < floorNet) vp += floorNet - net2;
  return vp;
}

/** line_items 합 (core.otdTotal 의존 없이 계산 — 순환 방지용 내부 헬퍼) */
export function otdOf(li: LineItems): number {
  return (
    li.vehicle_price +
    li.doc_fee +
    li.add_ons.reduce((s, a) => s + a.price, 0) +
    li.warranty +
    li.taxes_est +
    li.other_fees
  );
}
