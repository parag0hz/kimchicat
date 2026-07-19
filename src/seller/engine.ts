import type { SellerConfig, PricingAnchor, LineItems } from "@/core";
import type { SellerState, BuyerPressure, SellerReply, SellerMessageKind } from "./types";
import {
  buildLineItems,
  openingVehiclePrice,
  reservationNet,
  otdOf,
} from "./pricing";

/** net = OTD − 세금 = 차량가 + 수수료 (세금 제외, seller가 쥐는 금액) */
function netOf(li: LineItems): number {
  return otdOf(li) - li.taxes_est;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** buyer 수에 대한 반응 강도(0~1) — config.responds_to 기반 */
function pressureStrength(config: SellerConfig, pressure: BuyerPressure): number {
  switch (pressure.move) {
    case "leverage_competitor":
      return config.responds_to.competing_quote;
    case "cash_close":
      return config.responds_to.cash;
    case "walk":
      return config.responds_to.walk;
    case "attack_fee":
      return 0.5;
    case "counter":
      return 0.2;
    default:
      return 0.1;
  }
}

/** concession_style·라운드에 따른 양보 배수 */
function styleFactor(style: SellerConfig["concession_style"], round: number): number {
  switch (style) {
    case "firm":
      return 0.5;
    case "flexible":
      return 1.1;
    case "resists_then_folds":
      return Math.min(1, 0.15 + round * 0.3); // 초반 버티다 후반에 접음
    default:
      return 0.5;
  }
}

/** 이번 pressure에서 숨긴 수수료를 공개해야 하는가 */
function shouldReveal(config: SellerConfig, pressure: BuyerPressure): boolean {
  const rf = config.fee_behavior.reveals_fees;
  if (rf === "upfront") return true;
  const pressed = pressure.probes_full_otd === true;
  if (rf === "on_ask") return pressed;
  // "late": 전체 OTD를 콕 물거나 수수료를 직접 공격할 때
  return pressed || pressure.move === "attack_fee";
}

/** 현재 유지 중인 수수료 합 (제거·공개 반영) */
function feesKeptSum(config: SellerConfig, revealed: boolean, dropped: string[]): number {
  const d = new Set(dropped);
  const doc = d.has("doc_fee") ? 0 : config.fee_behavior.doc_fee;
  const addons = revealed
    ? config.fee_behavior.mandatory_addons
        .filter((a) => !d.has(a.name))
        .reduce((s, a) => s + a.price, 0)
    : 0;
  return doc + addons;
}

/** 대상 fee가 현재 존재해서 제거 가능한가 */
function feeExists(config: SellerConfig, line: string, revealed: boolean): boolean {
  if (line === "doc_fee") return config.fee_behavior.doc_fee > 0;
  return revealed && config.fee_behavior.mandatory_addons.some((a) => a.name === line);
}

function toReply(
  li: LineItems,
  vehiclePrice: number,
  revealed: boolean,
  dropped: string[],
  prevOtd: number,
  floorNet: number,
  kind: SellerMessageKind
): SellerReply {
  const otd = otdOf(li);
  return {
    otd,
    line_items: li,
    vehicle_price: vehiclePrice,
    revealed_fees: revealed,
    dropped_fees: dropped,
    conceded: otd < prevOtd,
    at_floor: netOf(li) <= floorNet + 5,
    message_kind: kind,
  };
}

/** seller의 첫 제안 (스티커). 강제옵션은 reveals_fees에 따라 숨길 수 있음(teaser). */
export function sellerOpen(config: SellerConfig, anchor: PricingAnchor): SellerReply {
  const vp = openingVehiclePrice(config, anchor);
  const revealed = config.fee_behavior.reveals_fees === "upfront";
  const li = buildLineItems(config, vp, revealed, []);
  return toReply(li, vp, revealed, [], Number.POSITIVE_INFINITY, reservationNet(config, anchor), "opening");
}

/**
 * buyer 압박에 대한 seller의 결정론 응답.
 * 불변식: 반환 net(=OTD−세금) ≥ reservationNet (예약가 밑 절대 안 팜).
 */
export function sellerRespond(
  config: SellerConfig,
  state: SellerState,
  pressure: BuyerPressure,
  anchor: PricingAnchor
): SellerReply {
  const floorNet = reservationNet(config, anchor);
  const curLi = buildLineItems(config, state.vehicle_price, state.revealed_fees, state.dropped_fees);
  const prevOtd = otdOf(curLi);

  let revealed = state.revealed_fees;
  const dropped = [...state.dropped_fees];

  // (1) 숨긴 수수료 공개 이벤트 — 이번 턴은 공개만(OTD 상승), 차값 양보 없음
  if (!revealed && shouldReveal(config, pressure)) {
    const li = buildLineItems(config, state.vehicle_price, true, dropped);
    return toReply(li, state.vehicle_price, true, dropped, prevOtd, floorNet, "reveal_fees");
  }

  // (2) 수수료 공격 — 대상 fee 제거 시도 (floor 지키면 수락)
  if (
    pressure.move === "attack_fee" &&
    pressure.target_line &&
    !dropped.includes(pressure.target_line) &&
    feeExists(config, pressure.target_line, revealed)
  ) {
    const cand = [...dropped, pressure.target_line];
    const li = buildLineItems(config, state.vehicle_price, revealed, cand);
    if (netOf(li) >= floorNet) {
      return toReply(li, state.vehicle_price, revealed, cand, prevOtd, floorNet, "drop_fee");
    }
    // floor 위반 → 아래 일반 로직으로(버팀)
  }

  // (3) 차값 양보 — buyer ask 방향으로 strength만큼, floor 사수
  const feesKept = feesKeptSum(config, revealed, dropped);
  const floorVp = floorNet - feesKept;
  const curNet = netOf(curLi); // = 현재 차값 + feesKept
  const strength = clamp01(pressureStrength(config, pressure) * styleFactor(config.concession_style, state.round));
  const askOtd = pressure.ask_value ?? prevOtd;
  const askNet = askOtd - curLi.taxes_est; // 근사(현재 세금 기준)
  const targetNet = Math.max(floorNet, Math.min(curNet, askNet));
  const desiredNet = Math.round(curNet - (curNet - targetNet) * strength);

  let newVp = desiredNet - feesKept;
  if (newVp < floorVp) newVp = floorVp; // 바닥 사수(필요시 진짜 가격으로 올림)
  if (newVp > state.vehicle_price && state.vehicle_price >= floorVp) {
    newVp = state.vehicle_price; // 바닥 위에서는 절대 올리지 않음(monotonic)
  }

  const li = buildLineItems(config, newVp, revealed, dropped);
  const kind: SellerMessageKind = otdOf(li) < prevOtd ? "concede" : "hold";
  return toReply(li, newVp, revealed, dropped, prevOtd, floorNet, kind);
}

/** SellerReply로부터 다음 라운드 SellerState 생성 */
export function advance(state: SellerState, reply: SellerReply): SellerState {
  return {
    round: state.round + 1,
    vehicle_price: reply.vehicle_price,
    revealed_fees: reply.revealed_fees,
    dropped_fees: reply.dropped_fees,
  };
}

/** 첫 SellerReply로부터 초기 SellerState */
export function initialState(reply: SellerReply): SellerState {
  return {
    round: 0,
    vehicle_price: reply.vehicle_price,
    revealed_fees: reply.revealed_fees,
    dropped_fees: reply.dropped_fees,
  };
}
