import type { SellerConfig, PricingAnchor, Payment, NegotiationMove } from "@/core";
import { nextMove, type NegotiationState } from "@/core";
import { sellerOpen, sellerRespond, advance, initialState } from "./engine";
import type { SellerReply, BuyerPressure } from "./types";

export interface SimTurn {
  round: number;
  buyer: NegotiationMove;
  seller: SellerReply;
}

export interface SimResult {
  seller_id: string;
  turns: SimTurn[];
  opening_otd: number;
  final_otd: number;
  outcome: "quote" | "callback" | "declined";
  moved: boolean; // 통화 중 가격이 실제로 움직였는가 (통과 요건)
}

export interface SimOptions {
  best_competitor?: number | null; // 실제 확보한 최저 경쟁 OTD (레버리지)
  payment?: Payment;
  maxRounds?: number;
}

/** buyer의 결정(NegotiationMove) → seller가 반응할 압박 형태 */
function toPressure(move: NegotiationMove): BuyerPressure {
  const m = (move.move === "concede" ? "counter" : move.move) as BuyerPressure["move"];
  return {
    move: m,
    ask_value: move.ask_value,
    target_line: move.target_line,
    probes_full_otd: move.move !== "anchor", // 첫 앵커 외엔 항상 전체 OTD 확인(fee-completeness)
  };
}

/** seller의 현재 공개된 line_items에서 제거 시도 가능한 fee 목록 */
function removableFees(reply: SellerReply): string[] {
  const fees: string[] = [];
  if (reply.line_items.doc_fee > 0) fees.push("doc_fee");
  for (const a of reply.line_items.add_ons) fees.push(a.name);
  return fees;
}

/**
 * 결정론 오프라인 협상: buyer(core.nextMove) ↔ seller(엔진).
 * 외부 API 없이 협상 루프·가격 변동·구조화 종료를 실증. (라이브 통화의 CI 안전망)
 */
export function simulateNegotiation(
  config: SellerConfig,
  anchor: PricingAnchor,
  opts: SimOptions = {}
): SimResult {
  const maxRounds = opts.maxRounds ?? 6;
  const payment = opts.payment ?? "cash";
  const best_competitor = opts.best_competitor ?? null;

  let sReply = sellerOpen(config, anchor);
  let sState = initialState(sReply);
  const opening_otd = sReply.otd;
  const turns: SimTurn[] = [];
  let cash_played = false;
  let outcome: SimResult["outcome"] = "callback"; // 라운드 소진 시 콜백

  for (let round = 0; round < maxRounds; round++) {
    const state: NegotiationState = {
      round,
      current_otd: sReply.otd,
      best_competitor,
      removable_fees: removableFees(sReply),
      payment,
      cash_played,
      rounds_exhausted: round >= maxRounds - 1,
    };
    const move = nextMove(state, anchor);
    if (move.move === "cash_close") cash_played = true;

    // 구조화 종료
    if (move.move === "accept") {
      outcome = "quote";
      turns.push({ round, buyer: move, seller: sReply });
      break;
    }
    if (move.move === "walk") {
      outcome = "declined";
      turns.push({ round, buyer: move, seller: sReply });
      break;
    }

    const reply = sellerRespond(config, sState, toPressure(move), anchor);
    turns.push({ round, buyer: move, seller: reply });
    sReply = reply;
    sState = advance(sState, reply);
  }

  return {
    seller_id: config.seller_id,
    turns,
    opening_otd,
    final_otd: sReply.otd,
    outcome,
    moved: sReply.otd < opening_otd,
  };
}
