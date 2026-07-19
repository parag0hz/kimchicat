// 문서 04 스키마를 TS 타입으로.
// 필드명은 wire JSON(snake_case)과 1:1 유지 — MCP 툴/저장소와 무마찰 interop 목적.

export type Payment = "cash" | "finance";
export type TitleStatus = "clean" | "salvage" | "rebuilt" | "unknown";
/** KBB식 컨디션 등급 (마모/사고 기반, good = 기준) */
export type Condition = "fair" | "good" | "very_good" | "excellent";
/** KBB식 판매/인증 등급 (가격 프리미엄 반영) — cpo=제조사 인증중고 */
export type Certification = "used" | "cpo" | "third_party_certified";
/** 정보성 연료 타입 (가격 미반영, 통화·리포트 표시용) */
export type FuelType = "gas" | "hybrid" | "plug_in_hybrid" | "electric" | "diesel";

export interface TradeIn {
  make: string;
  model: string;
  year: number;
  mileage: number;
}

export interface Vehicle {
  make: string;
  model: string;
  year: number;
  trim: string;
  mileage_max: number;
  color_pref?: string[];
  must_have?: string[];
  condition_min?: Condition;
  title?: TitleStatus;
  /** 인증 등급 — anchor에 프리미엄 반영 (cpo 등) */
  certification?: Certification;
  // ── 아래는 정보성(가격 미반영) — job_spec에 담고 통화·리포트에 표시 ──
  fuel?: FuelType;
  doors?: number;
  drivetrain?: string; // "fwd" | "awd" | "rwd" | "4wd"
}

/** 인테이크 산출물 — 사용자 확인 후 모든 통화에 verbatim 재사용 */
export interface JobSpec {
  spec_id: string;
  vehicle: Vehicle;
  budget: { max_otd: number; target_otd: number };
  payment: Payment;
  trade_in: TradeIn | null;
  location: { city: string; state: string; radius_mi: number };
  date_flex: boolean;
  confirmed_by_user: boolean;
}

export interface AddOn {
  name: string;
  price: number;
}

export interface LineItems {
  vehicle_price: number;
  doc_fee: number;
  add_ons: AddOn[];
  warranty: number;
  taxes_est: number;
  other_fees: number;
}

export type EstimateType = "firm" | "subject_to_inspection";
export type CallOutcome = "quote" | "callback" | "declined";

export type RedFlag =
  | "below_market_title_risk"
  | "excessive_fees"
  | "non_firm_quote"
  | "deposit_pressure"
  | "vin_mismatch";

/** 통화에서 추출, OTD로 정규화된 견적 */
export interface Quote {
  quote_id: string;
  seller_id: string;
  spec_id: string;
  line_items: LineItems;
  otd_total: number; // = 모든 line_items 합 (otdTotal로 계산)
  estimate_type: EstimateType;
  vs_market?: string; // "+15%" 형식 (Pricing Anchor 대비, 표시용)
  call_outcome: CallOutcome;
  evidence?: { transcript_ref?: string; recording_url?: string };
  red_flags?: RedFlag[];
  // red-flag 판정에 쓰이는 선택 필드 (문서 05)
  requires_nonrefundable_deposit?: boolean;
  vin?: string;
}

export interface MarketBand {
  low: number;
  fair: number;
  high: number;
}

/** job_spec 기반 협상 목표·red-flag 임계값 */
export interface PricingAnchor {
  spec_id: string;
  market: MarketBand;
  target_otd: number;
  walk_away: number;
  red_flag_low: number;
  fee_flag_ratio: number;
  source: string;
  as_of: string; // YYYY-MM-DD
}

// ── seller_config (카운터 에이전트 성격/전략) ──
export type SellerType = "dealer" | "private";
export type RevealsFees = "upfront" | "on_ask" | "late";
export type ConcessionStyle = "firm" | "resists_then_folds" | "flexible";

export interface FeeBehavior {
  doc_fee: number;
  mandatory_addons: AddOn[];
  reveals_fees: RevealsFees;
}

export interface SellerConfig {
  seller_id: string;
  display_name: string;
  type: SellerType;
  persona: string;
  reservation_pct: number; // fair 대비 최저 판매선 = fair*(1+pct)
  opening_pct: number; // 첫 제안
  fee_behavior: FeeBehavior;
  concession_style: ConcessionStyle;
  responds_to: { competing_quote: number; cash: number; walk: number }; // 0~1
}

// ── negotiation_move (전략 엔진 출력 — 대화로 표현) ──
export type MoveType =
  | "anchor"
  | "counter"
  | "leverage_competitor"
  | "attack_fee"
  | "cash_close"
  | "concede"
  | "accept"
  | "walk";

export interface NegotiationMove {
  move: MoveType;
  target_line?: string;
  ask_value?: number;
  justification?: string;
  script_hint?: string;
}

// ── report (최종 산출물) ──
export interface Report {
  spec_id: string;
  ranked: string[]; // quote_id, OTD 오름차순
  recommended: string;
  savings_vs_first: number;
  market_context: { fair: number };
  red_flags: Record<string, RedFlag[]>;
  evidence_pack: string[];
}
