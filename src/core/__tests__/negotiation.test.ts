import { describe, it, expect } from "vitest";
import { nextMove, midpoint, type NegotiationState } from "../negotiation";
import { computeAnchor } from "../anchor";
import { BENCHMARKS } from "../benchmarks";
import { civicSpec } from "./fixtures";

// anchor: fair 17400, target_otd 18200, walk_away 18966
const anchor = computeAnchor(civicSpec, BENCHMARKS, { asOf: "2026-07-18" });

/** 기본 상태 — payment finance(현금카드 비활성), 1라운드, 목표 초과 */
function state(overrides: Partial<NegotiationState> = {}): NegotiationState {
  return {
    round: 1,
    current_otd: 18500,
    best_competitor: null,
    removable_fees: [],
    payment: "finance",
    cash_played: false,
    rounds_exhausted: false,
    ...overrides,
  };
}

describe("midpoint", () => {
  it("반올림 중간값", () => {
    expect(midpoint(18500, 18200)).toBe(18350);
    expect(midpoint(100, 101)).toBe(101);
  });
});

describe("nextMove — 분기", () => {
  it("0라운드 → anchor (fair*0.98)", () => {
    const m = nextMove(state({ round: 0 }), anchor);
    expect(m.move).toBe("anchor");
    expect(m.ask_value).toBe(17052); // round(17400*0.98)
  });

  it("경쟁 견적 더 싸면 → leverage_competitor", () => {
    const m = nextMove(state({ current_otd: 18500, best_competitor: 17800 }), anchor);
    expect(m.move).toBe("leverage_competitor");
    expect(m.ask_value).toBe(17800);
  });

  it("제거 가능 수수료 있으면 → attack_fee (첫 fee 타겟)", () => {
    const m = nextMove(
      state({ removable_fees: ["doc_fee", "paint_protection"] }),
      anchor
    );
    expect(m.move).toBe("attack_fee");
    expect(m.target_line).toBe("doc_fee");
  });

  it("현금 + 미사용 → cash_close", () => {
    const m = nextMove(state({ payment: "cash", cash_played: false }), anchor);
    expect(m.move).toBe("cash_close");
  });

  it("목표 이내 → accept", () => {
    const m = nextMove(state({ current_otd: 18000 }), anchor);
    expect(m.move).toBe("accept");
    expect(m.ask_value).toBe(18000);
  });

  it("walk_away 초과 + 라운드 소진 → walk", () => {
    const m = nextMove(
      state({ current_otd: 19500, rounds_exhausted: true }),
      anchor
    );
    expect(m.move).toBe("walk");
  });

  it("그 외 → counter (중간값)", () => {
    const m = nextMove(state({ current_otd: 18500 }), anchor);
    expect(m.move).toBe("counter");
    expect(m.ask_value).toBe(18350); // midpoint(18500, 18200)
  });
});

describe("nextMove — 우선순위(concede 순서)", () => {
  it("leverage가 attack_fee보다 우선", () => {
    const m = nextMove(
      state({ best_competitor: 17800, removable_fees: ["doc_fee"] }),
      anchor
    );
    expect(m.move).toBe("leverage_competitor");
  });

  it("경쟁 견적 있으면 목표 이내여도 leverage 우선 (더 밀어붙임)", () => {
    const m = nextMove(
      state({ current_otd: 18000, best_competitor: 17500 }),
      anchor
    );
    expect(m.move).toBe("leverage_competitor");
  });

  it("현금 카드 이미 썼으면 cash_close 건너뜀 → counter", () => {
    const m = nextMove(
      state({ current_otd: 18500, payment: "cash", cash_played: true }),
      anchor
    );
    expect(m.move).toBe("counter");
  });

  it("walk_away 초과라도 라운드 안 끝났으면 counter", () => {
    const m = nextMove(
      state({ current_otd: 19500, rounds_exhausted: false }),
      anchor
    );
    expect(m.move).toBe("counter");
  });

  it("경쟁 견적이 현재보다 안 싸면 leverage 안 함", () => {
    const m = nextMove(
      state({ current_otd: 18500, best_competitor: 18600 }),
      anchor
    );
    expect(m.move).not.toBe("leverage_competitor");
  });
});
