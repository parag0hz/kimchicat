import type { JobSpec } from "@/core";

/**
 * D0 — 정본 데모 데이터셋 (PLAN.md M0).
 *
 * ⚠️ 마일리지를 정확히 50,000으로 고정한다. 슬라이드/07 앵커(fair 17,400 /
 * target 18,200 / red_flag_low 12,180)는 이 값에서만 재현된다("~52k"는 다른 숫자).
 * 모든 골든/데모 자산은 이 상수를 참조할 것.
 */
export const DEMO_MILEAGE = 50000;

/** 정본 데모 job_spec (2019 Honda Civic EX, 현금, San Diego). */
export const DEMO_SPEC: JobSpec = {
  spec_id: "js_demo",
  vehicle: {
    make: "Honda",
    model: "Civic",
    year: 2019,
    trim: "EX",
    mileage_max: DEMO_MILEAGE,
    color_pref: ["white", "gray"],
    must_have: ["backup_cam", "apple_carplay"],
    condition_min: "good",
    title: "clean",
  },
  budget: { max_otd: 19000, target_otd: 18200 },
  payment: "cash",
  trade_in: null,
  location: { city: "San Diego", state: "CA", radius_mi: 40 },
  date_flex: true,
  confirmed_by_user: false, // 컨펌 라우트에서만 true
};

/** computeAnchor(DEMO_SPEC)의 기대값 — 골든 참조 (마일리지 50k, good). */
export const DEMO_ANCHOR_EXPECTED = {
  fair: 17400,
  target_otd: 18200,
  walk_away: 18966,
  red_flag_low: 12180,
} as const;

/**
 * 07 데모 대본의 seller 목표 숫자 — SE4 preset 보정 및 골든 기준(참조).
 * (엔진이 이 숫자를 정확히 산출하도록 preset을 맞추는 것은 SE4 후속 작업.)
 */
export const DEMO_SELLER_TARGETS = {
  firm: { opening_otd: 18300, floor_otd: 17800, doc_fee: 799 },
  lowball: { sticker: 16900, full_otd: 19997, hidden_addons: 2098 },
  upseller: { otd: 18100, warranty_push: 1500 },
  private: { otd: 17600 },
} as const;
