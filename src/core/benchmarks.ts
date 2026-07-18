import type { MarketBand } from "./types";
import raw from "./data/benchmarks.json";

/**
 * 벤치마크 테이블 1행 — 대표 차종의 시장가 밴드.
 * 해커톤 데모 안정성을 위해 실시간 API 대신 고정 JSON 사용 (문서 05).
 */
export interface BenchmarkEntry {
  make: string;
  model: string;
  year: number;
  trim: string;
  ref_mileage: number; // 밴드가 기준으로 삼는 마일리지
  band: MarketBand;
  mileage_rate_per_10k?: number; // 기준 대비 10k마다 ±$ (기본 400)
  source?: string;
}

export const BENCHMARKS: BenchmarkEntry[] = raw as BenchmarkEntry[];

const norm = (s: string): string => s.trim().toLowerCase();

/** make/model/year/trim 정확 매칭 (대소문자·공백 무시). 없으면 undefined. */
export function lookupBenchmark(
  table: BenchmarkEntry[],
  make: string,
  model: string,
  year: number,
  trim: string
): BenchmarkEntry | undefined {
  return table.find(
    (e) =>
      norm(e.make) === norm(make) &&
      norm(e.model) === norm(model) &&
      e.year === year &&
      norm(e.trim) === norm(trim)
  );
}
