import type { Condition, Certification } from "./types";

/**
 * 버티컬 config — 도메인의 튜너블 파라미터를 한곳에 모은다.
 * pricing 레버 · red-flag 임계값 · 마일리지/컨디션 조정 계수가 여기에 분리돼 있어,
 * 다른 버티컬(예: 중고 오토바이·보트)로 교체하려면 이 config만 갈아끼우면 된다.
 * (벤치마크 시세는 별도 데이터: core/data/benchmarks.json)
 */
export interface VerticalConfig {
  /** 협상 목표·이탈선 배수 (fair 대비) */
  pricing: {
    target_otd_mult: number; // 목표 OTD ≈ fair * 이 값 (세금/등록 최소 가산)
    walk_away_mult: number; // 이탈선 ≈ fair * 이 값
  };
  /** red-flag 룰 임계값 */
  redflags: {
    below_market_ratio: number; // OTD < fair * 이 값 → 타이틀/사고 의심 (기본 30%↓)
    fee_flag_ratio: number; // 수수료합 > 차값 * 이 값 → 과다 수수료
  };
  /** 기준 마일리지 대비 10k마다 ±$ (차종별 override 없을 때) */
  mileage: { default_rate_per_10k: number };
  /** 컨디션 배수 (good = 기준 1.0) */
  condition: Record<Condition, number>;
  /** 인증 등급 프리미엄 배수 (used = 기준 1.0, cpo = 제조사 인증중고 프리미엄) */
  certification: Record<Certification, number>;
}

/** 현재 활성 버티컬: 중고차 (문서 05 기준값) */
export const USED_CAR_CONFIG: VerticalConfig = {
  pricing: { target_otd_mult: 1.046, walk_away_mult: 1.09 },
  redflags: { below_market_ratio: 0.7, fee_flag_ratio: 0.12 },
  mileage: { default_rate_per_10k: 400 },
  // KBB식 4단계 (Excellent > Very Good > Good > Fair)
  condition: { excellent: 1.03, very_good: 1.015, good: 1.0, fair: 0.94 },
  // KBB식 판매/인증 등급 — CPO(제조사 인증중고)는 보증+검사로 프리미엄
  certification: { used: 1.0, cpo: 1.06, third_party_certified: 1.03 },
};

/** 활성 config (교체 지점) */
export const VERTICAL: VerticalConfig = USED_CAR_CONFIG;
