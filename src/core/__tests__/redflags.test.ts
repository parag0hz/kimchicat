import { describe, it, expect } from "vitest";
import { detectRedFlags, vinModelYear, vinMatchesSpec } from "../redflags";
import { computeAnchor } from "../anchor";
import { BENCHMARKS } from "../benchmarks";
import { civicSpec, firmQuote, makeVin } from "./fixtures";
import type { Quote } from "../types";

const anchor = computeAnchor(civicSpec, BENCHMARKS, { asOf: "2026-07-18" });
// anchor: fair 17400, red_flag_low 12180, fee_flag_ratio 0.12

describe("vinModelYear", () => {
  it("7번째 문자·10번째 K → 2019", () => {
    expect(vinModelYear(makeVin("F", "K"))).toBe(2019);
  });
  it("10번째 J → 2018", () => {
    expect(vinModelYear(makeVin("F", "J"))).toBe(2018);
  });
  it("7번째 숫자면 1980 사이클 (K → 1989)", () => {
    expect(vinModelYear(makeVin("1", "K"))).toBe(1989);
  });
  it("길이 오류 → null", () => {
    expect(vinModelYear("SHORT")).toBeNull();
  });
  it("잘못된 연식 코드(I) → null", () => {
    expect(vinModelYear(makeVin("F", "I"))).toBeNull();
  });
});

describe("vinMatchesSpec", () => {
  it("연식 일치 → true", () => {
    expect(vinMatchesSpec(makeVin("F", "K"), civicSpec)).toBe(true); // 2019
  });
  it("연식 불일치 → false", () => {
    expect(vinMatchesSpec(makeVin("F", "J"), civicSpec)).toBe(false); // 2018 ≠ 2019
  });
});

describe("detectRedFlags", () => {
  it("정상 견적 → 플래그 없음", () => {
    const q: Quote = { ...firmQuote, otd_total: 19997 };
    expect(detectRedFlags(q, anchor)).toEqual([]);
  });

  it("시장 30%↓ → below_market_title_risk", () => {
    const q: Quote = {
      ...firmQuote,
      otd_total: 12000, // < red_flag_low 12180
      line_items: {
        vehicle_price: 10800,
        doc_fee: 0,
        add_ons: [],
        warranty: 0,
        taxes_est: 1200,
        other_fees: 0,
      },
    };
    expect(detectRedFlags(q, anchor)).toContain("below_market_title_risk");
  });

  it("수수료 과다 → excessive_fees", () => {
    // 수수료 899+1599=2498 > 16900*0.12=2028
    const q: Quote = {
      ...firmQuote,
      otd_total: 20598,
      line_items: {
        vehicle_price: 16900,
        doc_fee: 899,
        add_ons: [
          { name: "vin_etching", price: 399 },
          { name: "paint_protection", price: 1200 },
        ],
        warranty: 0,
        taxes_est: 1200,
        other_fees: 0,
      },
    };
    const flags = detectRedFlags(q, anchor);
    expect(flags).toContain("excessive_fees");
    expect(flags).not.toContain("below_market_title_risk");
  });

  it("subject_to_inspection → non_firm_quote", () => {
    const q: Quote = {
      ...firmQuote,
      otd_total: 19997,
      estimate_type: "subject_to_inspection",
    };
    expect(detectRedFlags(q, anchor)).toContain("non_firm_quote");
  });

  it("환불불가 보증금 → deposit_pressure", () => {
    const q: Quote = {
      ...firmQuote,
      otd_total: 19997,
      requires_nonrefundable_deposit: true,
    };
    expect(detectRedFlags(q, anchor)).toContain("deposit_pressure");
  });

  it("VIN 연식 불일치 → vin_mismatch (spec 제공 시)", () => {
    const q: Quote = {
      ...firmQuote,
      otd_total: 19997,
      vin: makeVin("F", "J"), // 2018 ≠ spec 2019
    };
    expect(detectRedFlags(q, anchor, { spec: civicSpec })).toContain(
      "vin_mismatch"
    );
  });

  it("VIN 연식 일치 → vin_mismatch 없음", () => {
    const q: Quote = {
      ...firmQuote,
      otd_total: 19997,
      vin: makeVin("F", "K"), // 2019
    };
    expect(detectRedFlags(q, anchor, { spec: civicSpec })).not.toContain(
      "vin_mismatch"
    );
  });
});
