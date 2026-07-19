import { describe, it, expect } from "vitest";
import {
  computeAnchor,
  mileageAdjust,
  conditionAdjust,
  certificationAdjust,
} from "../anchor";
import { BENCHMARKS } from "../benchmarks";
import { civicSpec } from "./fixtures";
import type { JobSpec } from "../types";

describe("mileageAdjust", () => {
  it("기준 초과 → 감가(음수)", () => {
    expect(mileageAdjust(60000, 50000, 400)).toBe(-400);
  });
  it("기준 미만 → 가산(양수)", () => {
    expect(mileageAdjust(40000, 50000, 400)).toBe(400);
  });
  it("기준과 동일 → 0", () => {
    expect(mileageAdjust(50000, 50000)).toBe(0);
  });
});

describe("conditionAdjust", () => {
  it("good = 기준값 유지", () => {
    expect(conditionAdjust(17400, "good")).toBe(17400);
  });
  it("excellent = +3%", () => {
    expect(conditionAdjust(17400, "excellent")).toBe(17922);
  });
  it("fair = -6%", () => {
    expect(conditionAdjust(17400, "fair")).toBe(16356);
  });
  it("very_good = +1.5% (KBB 4단계)", () => {
    expect(conditionAdjust(17400, "very_good")).toBe(17661);
  });
});

describe("certificationAdjust", () => {
  it("used = 기준값 유지 (프리미엄 없음)", () => {
    expect(certificationAdjust(17400, "used")).toBe(17400);
  });
  it("cpo = +6% (제조사 인증중고 프리미엄)", () => {
    expect(certificationAdjust(17400, "cpo")).toBe(18444);
  });
  it("third_party_certified = +3%", () => {
    expect(certificationAdjust(17400, "third_party_certified")).toBe(17922);
  });
  it("computeAnchor: cpo면 fair가 프리미엄만큼 오름", () => {
    const base = computeAnchor(civicSpec, BENCHMARKS);
    const cpo = computeAnchor(civicSpec, BENCHMARKS, { certification: "cpo" });
    expect(cpo.market.fair).toBe(Math.round(base.market.fair * 1.06));
    expect(cpo.market.fair).toBeGreaterThan(base.market.fair);
  });
});

describe("computeAnchor", () => {
  it("데모 기준값 (Civic @ 50k, good) — fair 17400, target 18200, red-flag 12180", () => {
    const anchor = computeAnchor(civicSpec, BENCHMARKS, { asOf: "2026-07-18" });
    expect(anchor.market.fair).toBe(17400);
    expect(anchor.market.low).toBe(15800);
    expect(anchor.market.high).toBe(18900);
    expect(anchor.target_otd).toBe(18200);
    expect(anchor.walk_away).toBe(18966);
    expect(anchor.red_flag_low).toBe(12180);
    expect(anchor.fee_flag_ratio).toBe(0.12);
    expect(anchor.as_of).toBe("2026-07-18");
    expect(anchor.spec_id).toBe("js_001");
  });

  it("마일리지 보정: 60k → fair 400 감가", () => {
    const anchor = computeAnchor(civicSpec, BENCHMARKS, { mileage: 60000 });
    expect(anchor.market.fair).toBe(17000);
  });

  it("컨디션 보정: fair 컨디션 → -6%", () => {
    const anchor = computeAnchor(civicSpec, BENCHMARKS, {
      mileage: 50000,
      condition: "fair",
    });
    expect(anchor.market.fair).toBe(16356);
  });

  it("차종별 mileage_rate 적용 (Corolla rate 380)", () => {
    const corollaSpec: JobSpec = {
      ...civicSpec,
      spec_id: "js_corolla",
      vehicle: {
        make: "Toyota",
        model: "Corolla",
        year: 2020,
        trim: "LE",
        mileage_max: 55000, // ref 45k 대비 +10k
      },
    };
    // fair 18200 - round((10000/10000)*380) = 17820
    const anchor = computeAnchor(corollaSpec, BENCHMARKS);
    expect(anchor.market.fair).toBe(17820);
  });

  it("벤치마크 없으면 throw", () => {
    const unknown: JobSpec = {
      ...civicSpec,
      vehicle: { ...civicSpec.vehicle, make: "Tesla", model: "Model S" },
    };
    expect(() => computeAnchor(unknown, BENCHMARKS)).toThrow(/benchmark 없음/);
  });
});
