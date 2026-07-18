import { describe, it, expect } from "vitest";
import {
  otdTotal,
  sumAddOns,
  feeTotal,
  vsMarketRatio,
  vsMarketLabel,
} from "../otd";
import { firmQuote } from "./fixtures";

describe("OTD 계산", () => {
  it("otdTotal = 모든 line_items 합", () => {
    // 16900 + 799 + (199+899) + 0 + 1200 + 0
    expect(otdTotal(firmQuote.line_items)).toBe(19997);
  });

  it("sumAddOns = add_ons 가격 합", () => {
    expect(sumAddOns(firmQuote.line_items)).toBe(1098);
  });

  it("feeTotal = doc_fee + add_ons + other_fees (warranty·tax 제외)", () => {
    expect(feeTotal(firmQuote.line_items)).toBe(1897);
  });

  it("add_ons 없으면 0", () => {
    expect(
      sumAddOns({ ...firmQuote.line_items, add_ons: [] })
    ).toBe(0);
  });
});

describe("시장가 대비", () => {
  it("vsMarketRatio = (otd - fair) / fair", () => {
    expect(vsMarketRatio(19997, 17400)).toBeCloseTo(0.1493, 4);
  });

  it("vsMarketLabel: 초과분은 +N%", () => {
    expect(vsMarketLabel(19997, 17400)).toBe("+15%");
  });

  it("vsMarketLabel: 미만은 -N%", () => {
    expect(vsMarketLabel(16900, 17400)).toBe("-3%");
  });
});
