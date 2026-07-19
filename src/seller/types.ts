import type { LineItems } from "@/core";

/**
 * seller 카운터 에이전트의 결정론 상태 (판단은 엔진, 말투는 프롬프트 — 판단≠표현).
 * 오프라인 시뮬레이션과 라이브 통화(seller_decide 게이트)가 공유.
 */
export interface SellerState {
  round: number; // 0 = 첫 제안
  vehicle_price: number; // 현재 제시 차량가
  revealed_fees: boolean; // 강제옵션/수수료를 공개했는가 (lowball은 늦게)
  dropped_fees: string[]; // 이미 양보(제거)한 fee line ("doc_fee" | add_on 이름)
}

/** buyer가 방금 둔 수 (core NegotiationMove를 seller가 반응할 형태로 요약) */
export interface BuyerPressure {
  move:
    | "anchor"
    | "counter"
    | "leverage_competitor"
    | "attack_fee"
    | "cash_close"
    | "accept"
    | "walk";
  ask_value?: number; // buyer 목표 OTD
  target_line?: string; // attack_fee 대상 fee
  probes_full_otd?: boolean; // "그게 전부 포함된 OTD 맞나요?" (fee 공개 트리거)
}

export type SellerMessageKind =
  | "opening"
  | "hold" // 양보 없이 버팀
  | "concede" // 차값 양보
  | "reveal_fees" // 숨긴 수수료 공개
  | "drop_fee" // 수수료 제거
  | "accept"; // 수락(예약가 이내)

/** seller 엔진 출력 — 판단만. 대화 표현은 렌더러/에이전트가 담당. */
export interface SellerReply {
  otd: number; // 새 제시 OTD (= line_items 합)
  line_items: LineItems; // 공개 상태·제거 반영한 항목별
  vehicle_price: number;
  revealed_fees: boolean;
  dropped_fees: string[];
  conceded: boolean; // 직전 대비 OTD가 내렸는가
  at_floor: boolean; // 예약가(net) 바닥에 도달했는가
  message_kind: SellerMessageKind;
}
