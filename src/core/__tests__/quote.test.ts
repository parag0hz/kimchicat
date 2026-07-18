import { describe, it, expect } from "vitest";
import { normalizeQuote, rankByOtd } from "../quote";
import { computeAnchor } from "../anchor";
import { BENCHMARKS } from "../benchmarks";
import { civicSpec, firmQuote } from "./fixtures";
import type { Quote } from "../types";

const anchor = computeAnchor(civicSpec, BENCHMARKS, { asOf: "2026-07-18" });

describe("normalizeQuote", () => {
  it("otd_total·vs_market·red_flags 채움", () => {
    const n = normalizeQuote(firmQuote, anchor, civicSpec);
    expect(n.otd_total).toBe(19997);
    expect(n.vs_market).toBe("+15%");
    expect(n.red_flags).toEqual([]);
  });

  it("원본 불변 (순수 함수)", () => {
    const before = firmQuote.otd_total;
    normalizeQuote(firmQuote, anchor, civicSpec);
    expect(firmQuote.otd_total).toBe(before);
    expect(firmQuote.vs_market).toBeUndefined();
  });
});

describe("rankByOtd", () => {
  it("OTD 오름차순 quote_id", () => {
    const quotes: Quote[] = [
      { ...firmQuote, quote_id: "q_A1", otd_total: 19997 },
      { ...firmQuote, quote_id: "q_priv", otd_total: 17600 },
      { ...firmQuote, quote_id: "q_firm", otd_total: 18300 },
    ];
    expect(rankByOtd(quotes)).toEqual(["q_priv", "q_firm", "q_A1"]);
  });
});
