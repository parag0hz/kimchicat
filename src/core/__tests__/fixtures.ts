import type { JobSpec, Quote } from "../types";

/** 데모 기준 job_spec (문서 04/07). mileage_max = ref(50k) → fair 보정 0. */
export const civicSpec: JobSpec = {
  spec_id: "js_001",
  vehicle: {
    make: "Honda",
    model: "Civic",
    year: 2019,
    trim: "EX",
    mileage_max: 50000,
    color_pref: ["white", "gray"],
    must_have: ["backup_cam", "apple_carplay"],
    condition_min: "good",
    title: "clean",
  },
  budget: { max_otd: 19000, target_otd: 18200 },
  payment: "cash",
  trade_in: null,
  location: { city: "Charlotte", state: "NC", radius_mi: 40 },
  date_flex: true,
  confirmed_by_user: true,
};

/** 문서 04의 예시 견적 (OTD 19,997 / 수수료 1,897). otd_total은 계산 대상이라 0. */
export const firmQuote: Quote = {
  quote_id: "q_A1",
  seller_id: "dealer_firm",
  spec_id: "js_001",
  line_items: {
    vehicle_price: 16900,
    doc_fee: 799,
    add_ons: [
      { name: "nitrogen_tires", price: 199 },
      { name: "paint_protection", price: 899 },
    ],
    warranty: 0,
    taxes_est: 1200,
    other_fees: 0,
  },
  otd_total: 0,
  estimate_type: "firm",
  call_outcome: "quote",
};

/** 17자 VIN 생성 — 7번째(연식 사이클 기준)·10번째(연식 코드) 자리만 지정 */
export function makeVin(pos7: string, pos10: string): string {
  const chars = "12345678901234567".split(""); // 17자
  chars[6] = pos7;
  chars[9] = pos10;
  return chars.join("");
}
