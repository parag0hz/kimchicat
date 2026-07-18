import type { PricingAnchor, NegotiationMove, Payment } from "./types";

/**
 * 협상 라운드의 현재 상태 (오케스트레이터가 통화 상태에서 채움).
 * 판단은 엔진(nextMove)이, 표현(대화)은 buyer 에이전트가 — 분리 원칙.
 */
export interface NegotiationState {
  round: number; // 0부터. 0 = 첫 수
  current_otd: number; // 상대(딜러)가 현재 제시한 OTD
  best_competitor: number | null; // 지금까지 실제로 모은 최저 경쟁 OTD (레버리지 원천)
  removable_fees: string[]; // 아직 제거 시도 가능한 fee line (예: "doc_fee", "paint_protection")
  payment: Payment;
  cash_played: boolean; // 현금 클로징 카드를 이미 썼는가
  rounds_exhausted: boolean; // 더 이상 라운드를 끌 수 없는가 (walk 판단용)
}

/** 두 값의 중간(반올림) */
export function midpoint(a: number, b: number): number {
  return Math.round((a + b) / 2);
}

/**
 * 다음 협상 수를 결정 (문서 06, 결정론 룰 — LLM 금지).
 *
 * 우선순위(= concede 순서 반영: 차값 사수 → 수수료부터 → 마지막에 소폭 가격):
 *  0. 첫 수: 낮게 앵커
 *  1. leverage_competitor: 실제 모은 더 싼 경쟁 견적으로 압박
 *  2. attack_fee: 차값은 두고 제거 가능한 수수료부터 공격
 *  3. cash_close: 현금 즉시 결제 카드
 *  4. accept: 목표 OTD 이내 도달
 *  5. walk: walk-away 초과 + 라운드 소진 → 구조화된 decline
 *  6. counter: 현재↔목표 중간값
 *
 * 레버리지는 오직 실제 경쟁 견적 + 시장가(anchor)에서만 (가짜 견적 금지 — 정직성).
 */
export function nextMove(
  state: NegotiationState,
  anchor: PricingAnchor
): NegotiationMove {
  const { market, target_otd, walk_away } = anchor;

  // 0. 첫 수 — 공정가 살짝 아래로 앵커
  if (state.round === 0) {
    const ask = Math.round(market.fair * 0.98);
    return {
      move: "anchor",
      ask_value: ask,
      justification: `시장 공정가 ${market.fair} 기준 앵커`,
      script_hint: `제가 알아본 시장가가 ${market.fair}선이라, OTD ${ask} 정도면 오늘 바로 진행할게요.`,
    };
  }

  // 1. 경쟁 견적 레버리지 (실제 모은 것만)
  if (state.best_competitor !== null && state.best_competitor < state.current_otd) {
    return {
      move: "leverage_competitor",
      ask_value: state.best_competitor,
      justification: `KBB 공정가 ${market.fair}; 확보한 경쟁 견적 ${state.best_competitor}`,
      script_hint: `다른 딜러가 OTD ${state.best_competitor}를 제시했어요. 여기서 맞춰주시면 바로 결정하겠습니다.`,
    };
  }

  // 2. 수수료 공격 (차값 사수, 제거 가능한 fee부터)
  const targetFee = state.removable_fees[0];
  if (targetFee !== undefined) {
    return {
      move: "attack_fee",
      target_line: targetFee,
      justification: `차량 가격은 유지, ${targetFee} 제거 우선`,
      script_hint: `${targetFee}는 빼주실 수 있죠? 그것만 정리되면 진행하겠습니다.`,
    };
  }

  // 3. 현금 클로징 카드
  if (state.payment === "cash" && !state.cash_played) {
    return {
      move: "cash_close",
      justification: "현금 즉시 결제 레버리지 미사용분",
      script_hint: "현금으로 오늘 바로 결제 가능합니다. 그러면 얼마까지 되나요?",
    };
  }

  // 4. 목표 도달 → 수락
  if (state.current_otd <= target_otd) {
    return {
      move: "accept",
      ask_value: state.current_otd,
      justification: `목표 OTD ${target_otd} 이내 도달`,
      script_hint: "좋습니다, 그 조건으로 진행하겠습니다.",
    };
  }

  // 5. walk-away (초과 + 라운드 소진) → 구조화된 decline
  if (state.current_otd > walk_away && state.rounds_exhausted) {
    return {
      move: "walk",
      justification: `walk-away ${walk_away} 초과 + 라운드 소진`,
      script_hint: "이 조건으로는 어렵겠네요. 조건이 바뀌면 연락 주세요. 감사합니다.",
    };
  }

  // 6. 그 외 — 현재↔목표 중간값으로 카운터
  const ask = midpoint(state.current_otd, target_otd);
  return {
    move: "counter",
    ask_value: ask,
    justification: `현재 ${state.current_otd} ↔ 목표 ${target_otd} 중간`,
    script_hint: `OTD ${ask}까지 맞춰주시면 바로 계약하겠습니다.`,
  };
}
