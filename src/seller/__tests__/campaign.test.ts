import { describe, it, expect } from "vitest";
import { computeAnchor, BENCHMARKS } from "@/core";
import { DEMO_SPEC } from "@/demo/canonical";
import { runCampaign } from "../campaign";
import { reservationNet } from "../pricing";
import { SELLER_PRESETS } from "../presets";

const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });

describe("runCampaign", () => {
  it("4개 seller, OTD 오름차순, 개인 판매자가 최저가", () => {
    const { rows } = runCampaign(anchor, DEMO_SPEC);
    expect(rows).toHaveLength(4);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i]!.quote.otd_total).toBeGreaterThanOrEqual(rows[i - 1]!.quote.otd_total);
    }
    expect(rows[0]!.cfg.seller_id).toBe("private_seller");
  });

  it("모든 견적이 예약가(net) 밑으로 안 내려감 + red_flags 계산됨", () => {
    const { rows } = runCampaign(anchor, DEMO_SPEC);
    for (const r of rows) {
      const floor = reservationNet(SELLER_PRESETS[personaKey(r.cfg.persona)]!, anchor);
      const net = r.quote.otd_total - r.quote.line_items.taxes_est;
      expect(net).toBeGreaterThanOrEqual(floor - 2);
      expect(Array.isArray(r.quote.red_flags)).toBe(true);
    }
  });

  it("lowball은 excessive_fees 플래그", () => {
    const { rows } = runCampaign(anchor, DEMO_SPEC);
    const low = rows.find((r) => r.cfg.persona === "lowball_hidden_fees")!;
    expect(low.quote.red_flags).toContain("excessive_fees");
  });
});

function personaKey(p: string): string {
  return p; // preset 키 == persona 이름
}
