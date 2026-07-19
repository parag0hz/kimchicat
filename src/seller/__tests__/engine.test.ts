import { describe, it, expect } from "vitest";
import { computeAnchor, BENCHMARKS } from "@/core";
import { DEMO_SPEC } from "@/demo/canonical";
import { sellerOpen, sellerRespond, advance, initialState } from "../engine";
import { reservationNet } from "../pricing";
import { SELLER_PRESETS, PRESET_ORDER } from "../presets";
import type { BuyerPressure } from "../types";

const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });
const netOf = (otd: number, taxes: number) => otd - taxes;

describe("sellerOpen", () => {
  it("upfront 페르소나는 첫 제안에 수수료 공개", () => {
    const r = sellerOpen(SELLER_PRESETS.firm!, anchor);
    expect(r.message_kind).toBe("opening");
    expect(r.revealed_fees).toBe(true);
  });
  it("late 페르소나(lowball)는 첫 제안에 강제옵션 숨김", () => {
    const r = sellerOpen(SELLER_PRESETS.lowball_hidden_fees!, anchor);
    expect(r.revealed_fees).toBe(false);
    expect(r.line_items.add_ons).toEqual([]);
  });
});

describe("floor 불변식 (예약가 밑 절대 안 팜) — 전 프리셋 × 압박 시퀀스", () => {
  const pressures: BuyerPressure[] = [
    { move: "counter", ask_value: 18000 },
    { move: "leverage_competitor", ask_value: 17600 },
    { move: "attack_fee", target_line: "doc_fee" },
    { move: "cash_close" },
    { move: "leverage_competitor", ask_value: 17000, probes_full_otd: true },
    { move: "walk", ask_value: 16500 },
    { move: "counter", ask_value: 16000 },
  ];

  it("모든 sellerRespond 출력의 net ≥ reservationNet", () => {
    for (const key of PRESET_ORDER) {
      const config = SELLER_PRESETS[key]!;
      const floor = reservationNet(config, anchor);
      let reply = sellerOpen(config, anchor);
      let state = initialState(reply);
      for (const p of pressures) {
        reply = sellerRespond(config, state, p, anchor);
        const net = netOf(reply.otd, reply.line_items.taxes_est);
        expect(net, `${key} @round${state.round} move=${p.move}`).toBeGreaterThanOrEqual(floor);
        state = advance(state, reply);
      }
    }
  });
});

describe("sellerRespond 거동", () => {
  it("반복 압박 시 OTD는 비증가(수수료 공개 없는 firm)", () => {
    const config = SELLER_PRESETS.firm!;
    let reply = sellerOpen(config, anchor);
    let state = initialState(reply);
    let prev = reply.otd;
    for (let i = 0; i < 5; i++) {
      reply = sellerRespond(config, state, { move: "leverage_competitor", ask_value: 17500 }, anchor);
      expect(reply.otd).toBeLessThanOrEqual(prev);
      prev = reply.otd;
      state = advance(state, reply);
    }
  });

  it("attack_fee(doc_fee) → 수수료 제거 (floor 여유 있을 때)", () => {
    const config = SELLER_PRESETS.firm!;
    const open = sellerOpen(config, anchor);
    const reply = sellerRespond(config, initialState(open), { move: "attack_fee", target_line: "doc_fee" }, anchor);
    expect(reply.line_items.doc_fee).toBe(0);
    expect(reply.dropped_fees).toContain("doc_fee");
    expect(reply.message_kind).toBe("drop_fee");
    expect(reply.otd).toBeLessThan(open.otd);
  });

  it("lowball: 전체 OTD 캐물으면 강제옵션 공개 → OTD 상승", () => {
    const config = SELLER_PRESETS.lowball_hidden_fees!;
    const open = sellerOpen(config, anchor);
    expect(open.line_items.add_ons).toEqual([]);
    const reply = sellerRespond(config, initialState(open), { move: "counter", ask_value: 18000, probes_full_otd: true }, anchor);
    expect(reply.revealed_fees).toBe(true);
    expect(reply.line_items.add_ons.length).toBe(3);
    expect(reply.otd).toBeGreaterThan(open.otd);
    expect(reply.message_kind).toBe("reveal_fees");
  });

  it("개인 판매자는 경쟁 견적에 실제로 양보", () => {
    const config = SELLER_PRESETS.motivated_private!;
    const open = sellerOpen(config, anchor);
    const reply = sellerRespond(config, initialState(open), { move: "leverage_competitor", ask_value: 16900 }, anchor);
    expect(reply.conceded).toBe(true);
    expect(reply.otd).toBeLessThan(open.otd);
  });
});
