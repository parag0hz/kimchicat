import { describe, it, expect } from "vitest";
import { parseFields, extractedToJobSpec } from "../extract";

describe("parseFields", () => {
  it("정상 JSON + 정규화 (52k→52000, $18k→18000)", () => {
    const raw =
      '{"make":"Honda","model":"Civic","year":2019,"trim":"EX","mileage_max":"52k","max_otd":"$18k","target_otd":null,"payment":"cash","city":"San Diego","state":"CA","condition_min":"good","title":"clean"}';
    const f = parseFields(raw);
    expect(f.make).toBe("Honda");
    expect(f.year).toBe(2019);
    expect(f.mileage_max).toBe(52000);
    expect(f.max_otd).toBe(18000);
    expect(f.payment).toBe("cash");
  });

  it("코드펜스/여분 텍스트 안에서도 JSON 추출", () => {
    const raw = "```json\n{\"make\":\"Toyota\",\"model\":\"Corolla\"}\n```";
    expect(parseFields(raw).make).toBe("Toyota");
  });

  it("깨진 JSON → 전부 null", () => {
    expect(parseFields("sorry, not json").make).toBeNull();
  });

  it("허용 안 된 enum → null", () => {
    expect(parseFields('{"payment":"credit"}').payment).toBeNull();
  });
});

describe("extractedToJobSpec", () => {
  it("job_spec 조립 + target 기본값(max*0.96) + confirmed=false", () => {
    const f = parseFields(
      '{"make":"Honda","model":"Civic","year":2019,"trim":"EX","mileage_max":52000,"max_otd":18000}'
    );
    const { spec, missing } = extractedToJobSpec(f, "js_x");
    expect(spec.vehicle.make).toBe("Honda");
    expect(spec.budget.target_otd).toBe(17280); // round(18000*0.96)
    expect(spec.confirmed_by_user).toBe(false);
    expect(missing).toEqual([]);
  });

  it("부족 필드 리포트", () => {
    const { missing } = extractedToJobSpec(parseFields('{"make":"Honda"}'), "js_y");
    expect(missing).toContain("model");
    expect(missing).toContain("max_otd");
  });
});
