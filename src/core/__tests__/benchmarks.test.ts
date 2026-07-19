import { describe, it, expect } from "vitest";
import { BENCHMARKS, lookupBenchmark } from "../benchmarks";

/**
 * 음성/추출이 모델명을 제각각("Mazda3"·"Mazda 3"·"3"·"Honda Civic")으로 내놓아도
 * 벤치마크 정확 매칭이 되어야 한다. 단, trim·year가 다른 near-miss는 계속 차단.
 * (워크플로우 적대검증에서 발견된 Mazda3 결함 회귀 방지)
 */
describe("lookupBenchmark 모델명 정규화", () => {
  it("Mazda3: 'Mazda3'·'Mazda 3'·'3' 모두 2018 Mazda Mazda3 Touring에 매칭", () => {
    for (const model of ["Mazda3", "Mazda 3", "3", "mazda3", "MAZDA 3"]) {
      const e = lookupBenchmark(BENCHMARKS, "Mazda", model, 2018, "Touring");
      expect(e, `model='${model}'`).toBeDefined();
      expect(e?.model).toBe("Mazda3");
    }
  });

  it("model에 make가 접두로 붙어도 매칭 ('Honda Civic' → Civic EX)", () => {
    const e = lookupBenchmark(BENCHMARKS, "Honda", "Honda Civic", 2019, "EX");
    expect(e).toBeDefined();
    expect(e?.model).toBe("Civic");
  });

  it("make 대소문자/공백 무시", () => {
    expect(lookupBenchmark(BENCHMARKS, " honda ", "civic", 2019, "ex")).toBeDefined();
  });

  it("지원 5종 정확 스펙은 모두 매칭", () => {
    for (const b of BENCHMARKS) {
      expect(
        lookupBenchmark(BENCHMARKS, b.make, b.model, b.year, b.trim),
        `${b.year} ${b.make} ${b.model} ${b.trim}`
      ).toBeDefined();
    }
  });

  it("near-miss는 차단: 트림 다름 (Civic Si)", () => {
    expect(lookupBenchmark(BENCHMARKS, "Honda", "Civic", 2019, "Si")).toBeUndefined();
  });

  it("near-miss는 차단: 연식 다름 (2020 Civic EX)", () => {
    expect(lookupBenchmark(BENCHMARKS, "Honda", "Civic", 2020, "EX")).toBeUndefined();
  });

  it("near-miss는 차단: 트림 하이픈 변형 (EX-L ≠ EX)", () => {
    expect(lookupBenchmark(BENCHMARKS, "Honda", "Civic", 2019, "EX-L")).toBeUndefined();
  });

  it("미지원 차종은 undefined (RAV4)", () => {
    expect(lookupBenchmark(BENCHMARKS, "Toyota", "RAV4", 2021, "XLE")).toBeUndefined();
  });

  it("빈 make/model은 매칭 안 됨", () => {
    expect(lookupBenchmark(BENCHMARKS, "", "", 2019, "EX")).toBeUndefined();
  });
});
