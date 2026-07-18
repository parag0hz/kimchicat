import type { Quote, PricingAnchor, RedFlag, JobSpec } from "./types";
import { feeTotal } from "./otd";

/** VIN 10번째 자리 연식 코드 (I·O·Q 제외 30개 주기) */
const VIN_YEAR_CODES = "ABCDEFGHJKLMNPRSTVWXY123456789";

/**
 * VIN(17자) → 모델 연식. 7번째 자리가 숫자면 1980~, 문자면 2010~ 사이클.
 * 디코드 불가(길이·코드 오류) 시 null.
 */
export function vinModelYear(vin: string): number | null {
  if (vin.length !== 17) return null;
  const code = vin.charAt(9).toUpperCase(); // 10번째 자리
  const idx = VIN_YEAR_CODES.indexOf(code);
  if (idx < 0) return null;
  const pos7IsDigit = /[0-9]/.test(vin.charAt(6)); // 7번째 자리
  const base = pos7IsDigit ? 1980 : 2010;
  return base + idx;
}

/** VIN 연식이 job_spec 차량 연식과 일치하는가 (디코드 불가 시 false) */
export function vinMatchesSpec(vin: string, spec: JobSpec): boolean {
  const year = vinModelYear(vin);
  if (year === null) return false;
  return year === spec.vehicle.year;
}

export interface RedFlagContext {
  spec?: JobSpec; // vin_mismatch 판정용 (선택)
}

/**
 * 중고차 red-flag 탐지 (문서 05). 전부 결정론.
 * - below_market_title_risk: OTD가 시장 30%↓ (사고/침수/salvage 의심)
 * - excessive_fees: 수수료합 > 차값 * fee_flag_ratio
 * - non_firm_quote: subject_to_inspection (당일 변동 위험)
 * - deposit_pressure: 환불불가 보증금 요구
 * - vin_mismatch: VIN 연식이 spec과 불일치 (spec 제공 시)
 */
export function detectRedFlags(
  quote: Quote,
  anchor: PricingAnchor,
  ctx: RedFlagContext = {}
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (quote.otd_total < anchor.red_flag_low) {
    flags.push("below_market_title_risk");
  }

  const fees = feeTotal(quote.line_items);
  if (fees > quote.line_items.vehicle_price * anchor.fee_flag_ratio) {
    flags.push("excessive_fees");
  }

  if (quote.estimate_type === "subject_to_inspection") {
    flags.push("non_firm_quote");
  }

  if (quote.requires_nonrefundable_deposit) {
    flags.push("deposit_pressure");
  }

  if (quote.vin && ctx.spec && !vinMatchesSpec(quote.vin, ctx.spec)) {
    flags.push("vin_mismatch");
  }

  return flags;
}
