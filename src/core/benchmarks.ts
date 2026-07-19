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
const collapse = (s: string): string => s.trim().toLowerCase().replace(/[\s-]+/g, "");

/**
 * 모델명 정규화: 공백/하이픈 제거 + 앞에 붙은 make 토큰 제거.
 * 음성/추출이 "Mazda3"·"Mazda 3"·"3"·"Honda Civic" 처럼 제각각 내놓아도
 * make를 앞에서 떼고 비교해 벤치마크의 정확 모델명과 매칭시킨다.
 * (trim은 정규화하지 않음 — EX vs EX-L 같은 near-miss는 계속 구별돼야 함)
 */
function normModel(model: string, make: string): string {
  let m = collapse(model);
  const mk = collapse(make);
  if (mk && m.startsWith(mk) && m.length > mk.length) m = m.slice(mk.length);
  return m;
}

/** make/model/year/trim 매칭 (대소문자·공백·make접두 무시, trim·year는 정확). 없으면 undefined. */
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
      normModel(e.model, e.make) === normModel(model, make) &&
      e.year === year &&
      norm(e.trim) === norm(trim)
  );
}
