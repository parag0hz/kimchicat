import { describe, it, expect } from "vitest";
import { computeAnchor, BENCHMARKS } from "@/core";
import { DEMO_SPEC } from "@/demo/canonical";
import { simulateNegotiation } from "../simulate";
import { reservationNet } from "../pricing";
import { SELLER_PRESETS, PRESET_ORDER } from "../presets";

const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });

describe("simulateNegotiation (오프라인 buyer↔seller)", () => {
  it("개인 판매자: 현금+경쟁견적 레버리지 → 가격 이동 + 구조화 종료", () => {
    const r = simulateNegotiation(SELLER_PRESETS.motivated_private!, anchor, {
      best_competitor: 17600,
      payment: "cash",
    });
    expect(r.moved).toBe(true);
    expect(r.final_otd).toBeLessThan(r.opening_otd);
    expect(["quote", "callback", "declined"]).toContain(r.outcome);
  });

  it("강경 딜러도 경쟁견적 레버리지에 실제로 양보", () => {
    const r = simulateNegotiation(SELLER_PRESETS.firm!, anchor, {
      best_competitor: 17600,
      payment: "cash",
    });
    expect(r.moved).toBe(true);
  });

  it("lowball: 협상 중 숨긴 강제옵션이 공개됨(fee-completeness)", () => {
    const r = simulateNegotiation(SELLER_PRESETS.lowball_hidden_fees!, anchor, {
      best_competitor: 17600,
      payment: "cash",
    });
    const revealed = r.turns.find((t) => t.seller.line_items.add_ons.length > 0);
    expect(revealed).toBeDefined();
  });

  it("모든 페르소나: 협상 내내 예약가(net) 밑으로 안 팜 + 구조화 종료", () => {
    for (const key of PRESET_ORDER) {
      const config = SELLER_PRESETS[key]!;
      const floor = reservationNet(config, anchor);
      const r = simulateNegotiation(config, anchor, {
        best_competitor: 16000,
        payment: "cash",
        maxRounds: 8,
      });
      for (const t of r.turns) {
        const net = t.seller.otd - t.seller.line_items.taxes_est;
        expect(net, `${key} net floor`).toBeGreaterThanOrEqual(floor);
      }
      expect(["quote", "callback", "declined"]).toContain(r.outcome);
    }
  });
});
