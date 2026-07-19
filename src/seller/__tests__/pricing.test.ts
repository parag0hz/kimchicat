import { describe, it, expect } from "vitest";
import { computeAnchor, BENCHMARKS } from "@/core";
import { DEMO_SPEC } from "@/demo/canonical";
import {
  estimateTaxes,
  netToSeller,
  reservationNet,
  buildLineItems,
  otdOf,
} from "../pricing";
import { SELLER_PRESETS } from "../presets";

const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });
// fair 17,400

describe("pricing 헬퍼", () => {
  it("estimateTaxes = 차량가 * 7.2%", () => {
    expect(estimateTaxes(16900)).toBe(1217);
  });
  it("netToSeller = OTD − 세금", () => {
    expect(netToSeller(19997, 1200)).toBe(18797);
  });
  it("reservationNet = fair*(1+reservation_pct)", () => {
    expect(reservationNet(SELLER_PRESETS.firm!, anchor)).toBe(16530); // -0.05
    expect(reservationNet(SELLER_PRESETS.motivated_private!, anchor)).toBe(15834); // -0.09
  });
});

describe("buildLineItems 공개/제거", () => {
  const lowball = SELLER_PRESETS.lowball_hidden_fees!;

  it("숨김(revealed=false) → add_ons 비어있음", () => {
    expect(buildLineItems(lowball, 16000, false).add_ons).toEqual([]);
  });
  it("공개(revealed=true) → 강제옵션 합 2,098", () => {
    const li = buildLineItems(lowball, 16000, true);
    expect(li.add_ons.reduce((s, a) => s + a.price, 0)).toBe(2098);
  });
  it("dropped에 doc_fee → doc_fee 0", () => {
    expect(buildLineItems(SELLER_PRESETS.firm!, 16000, true, ["doc_fee"]).doc_fee).toBe(0);
  });
  it("otdOf = 모든 항목 합", () => {
    const li = buildLineItems(SELLER_PRESETS.firm!, 16000, true);
    // 16000 + 799 + 0 + 0 + taxes(1152) + 0
    expect(otdOf(li)).toBe(16000 + 799 + estimateTaxes(16000));
  });
});
