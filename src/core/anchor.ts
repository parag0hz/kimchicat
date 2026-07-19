import type { JobSpec, PricingAnchor, Condition, Certification, MarketBand } from "./types";
import { lookupBenchmark, type BenchmarkEntry } from "./benchmarks";
import { VERTICAL } from "./config";

// 아래 상수들은 버티컬 config(core/config.ts)에서 가져온다 — 값 정의는 그쪽에 분리.
/** 기준 마일리지 대비 10k마다 감가/가산 (차종별 override 없으면 기본) */
export const DEFAULT_MILEAGE_RATE_PER_10K = VERTICAL.mileage.default_rate_per_10k;

/** 컨디션 배수 (good = 기준) */
export const CONDITION_MULTIPLIER: Record<Condition, number> = VERTICAL.condition;

/** 인증 등급 프리미엄 배수 (used = 기준) */
export const CERTIFICATION_MULTIPLIER: Record<Certification, number> = VERTICAL.certification;

/** 상수 (문서 05 — core/config.ts의 버티컬 config에서 파생) */
export const TARGET_OTD_MULT = VERTICAL.pricing.target_otd_mult;
export const WALK_AWAY_MULT = VERTICAL.pricing.walk_away_mult;
export const RED_FLAG_LOW_MULT = VERTICAL.redflags.below_market_ratio;
export const FEE_FLAG_RATIO = VERTICAL.redflags.fee_flag_ratio;

/**
 * 마일리지 보정 델타. 기준보다 많이 달렸으면 음수(감가), 적으면 양수(가산).
 * 예) 기준 50k, 실제 60k, rate 400 → -400.
 */
export function mileageAdjust(
  mileage: number,
  refMileage: number,
  ratePer10k: number = DEFAULT_MILEAGE_RATE_PER_10K
): number {
  const delta = Math.round(((mileage - refMileage) / 10000) * ratePer10k);
  return delta === 0 ? 0 : -delta; // -0 방지
}

/** 컨디션 보정 (fair에 배수 적용, 반올림) */
export function conditionAdjust(fair: number, condition: Condition): number {
  return Math.round(fair * CONDITION_MULTIPLIER[condition]);
}

/** 인증 등급 보정 (fair에 프리미엄 배수 — cpo 등, used = 변화 없음) */
export function certificationAdjust(fair: number, certification: Certification): number {
  return Math.round(fair * CERTIFICATION_MULTIPLIER[certification]);
}

export interface ComputeAnchorOptions {
  mileage?: number; // 명시 마일리지 (기본: spec.vehicle.mileage_max)
  condition?: Condition; // 명시 컨디션 (기본: spec.vehicle.condition_min ?? "good")
  certification?: Certification; // 명시 인증 (기본: spec.vehicle.certification ?? "used")
  asOf?: string; // YYYY-MM-DD (기본: 오늘)
}

/**
 * job_spec → 공정가 밴드 + 협상 목표 + red-flag 임계값 (문서 05).
 * 전부 결정론. LLM 금지.
 */
export function computeAnchor(
  spec: JobSpec,
  table: BenchmarkEntry[],
  opts: ComputeAnchorOptions = {}
): PricingAnchor {
  const v = spec.vehicle;
  const entry = lookupBenchmark(table, v.make, v.model, v.year, v.trim);
  if (!entry) {
    throw new Error(
      `benchmark 없음: ${v.year} ${v.make} ${v.model} ${v.trim}`
    );
  }

  const mileage = opts.mileage ?? v.mileage_max;
  const condition = opts.condition ?? v.condition_min ?? "good";
  const certification = opts.certification ?? v.certification ?? "used";

  // fair만 mileage/condition/certification 보정 (low/high는 밴드 원본 유지 — 문서 05)
  let fair = entry.band.fair;
  fair += mileageAdjust(mileage, entry.ref_mileage, entry.mileage_rate_per_10k);
  fair = conditionAdjust(fair, condition);
  fair = certificationAdjust(fair, certification); // used=1.0 → 기본은 변화 없음

  const market: MarketBand = { low: entry.band.low, fair, high: entry.band.high };

  return {
    spec_id: spec.spec_id,
    market,
    target_otd: Math.round(fair * TARGET_OTD_MULT),
    walk_away: Math.round(fair * WALK_AWAY_MULT),
    red_flag_low: Math.round(fair * RED_FLAG_LOW_MULT),
    fee_flag_ratio: FEE_FLAG_RATIO,
    source: "benchmark_table + mileage/condition adj",
    as_of: opts.asOf ?? new Date().toISOString().slice(0, 10),
  };
}
