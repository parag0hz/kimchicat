import type { JobSpec, Payment, Condition, Certification, FuelType, TitleStatus } from "@/core";

/** Claude가 매물/요청 텍스트에서 뽑는 원시 필드 (모르면 null) */
export interface ExtractedFields {
  make: string | null;
  model: string | null;
  year: number | null;
  trim: string | null;
  mileage_max: number | null;
  max_otd: number | null;
  target_otd: number | null;
  payment: Payment | null;
  city: string | null;
  state: string | null;
  condition_min: Condition | null;
  certification: Certification | null; // 인증 등급 (가격 반영)
  title: TitleStatus | null;
  // ── 정보성(가격 미반영) ──
  fuel: FuelType | null;
  doors: number | null;
  drivetrain: string | null;
}

const EMPTY: ExtractedFields = {
  make: null,
  model: null,
  year: null,
  trim: null,
  mileage_max: null,
  max_otd: null,
  target_otd: null,
  payment: null,
  city: null,
  state: null,
  condition_min: null,
  certification: null,
  title: null,
  fuel: null,
  doors: null,
  drivetrain: null,
};

/** Claude 시스템 프롬프트 — 구매자 요구사항 추출 (JSON only) */
export const EXTRACT_SYSTEM = `You extract a used-car BUYER's requirements from free text (a listing they like, a quote, or a plain request) into JSON.

Return ONLY a JSON object with EXACTLY these keys (use null when not stated — do not guess):
{
  "make": string|null, "model": string|null, "year": number|null, "trim": string|null,
  "mileage_max": number|null,          // max acceptable mileage (integer)
  "max_otd": number|null,              // buyer's max out-the-door budget (integer USD)
  "target_otd": number|null,           // buyer's ideal/target OTD (integer USD)
  "payment": "cash"|"finance"|null,
  "city": string|null, "state": string|null,   // 2-letter state
  "condition_min": "fair"|"good"|"very_good"|"excellent"|null,   // KBB condition rating
  "certification": "used"|"cpo"|"third_party_certified"|null,    // cpo = manufacturer certified pre-owned
  "title": "clean"|"salvage"|"rebuilt"|"unknown"|null,
  "fuel": "gas"|"hybrid"|"plug_in_hybrid"|"electric"|"diesel"|null,
  "doors": number|null,
  "drivetrain": string|null            // e.g. "fwd","awd","rwd","4wd"
}
Normalize "52k miles" -> 52000, "$18k" -> 18000. "certified pre-owned"/"CPO" -> "cpo".
Output JSON only, no prose, no code fences.`;

function toNum(v: unknown): number | null {
  if (typeof v === "number" && !Number.isNaN(v)) return Math.round(v);
  if (typeof v === "string") {
    const s = v.toLowerCase().replace(/[,$\s]/g, "");
    const k = s.match(/^(\d+(?:\.\d+)?)k$/);
    if (k?.[1]) return Math.round(parseFloat(k[1]) * 1000);
    const n = parseFloat(s);
    return Number.isNaN(n) ? null : Math.round(n);
  }
  return null;
}

function toStr(v: unknown): string | null {
  if (typeof v === "string" && v.trim()) return v.trim();
  return null;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | null {
  if (typeof v === "string") {
    const l = v.trim().toLowerCase();
    return (allowed.find((a) => a === l) as T | undefined) ?? null;
  }
  return null;
}

/** Claude 원시 응답 문자열 → ExtractedFields (관대한 파싱: 코드펜스/여분 텍스트 허용) */
export function parseFields(raw: string): ExtractedFields {
  let obj: Record<string, unknown> = {};
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    const slice = start >= 0 && end > start ? raw.slice(start, end + 1) : raw;
    obj = JSON.parse(slice) as Record<string, unknown>;
  } catch {
    return { ...EMPTY };
  }
  return {
    make: toStr(obj.make),
    model: toStr(obj.model),
    year: toNum(obj.year),
    trim: toStr(obj.trim),
    mileage_max: toNum(obj.mileage_max),
    max_otd: toNum(obj.max_otd),
    target_otd: toNum(obj.target_otd),
    payment: oneOf(obj.payment, ["cash", "finance"] as const),
    city: toStr(obj.city),
    state: toStr(obj.state),
    condition_min: oneOf(obj.condition_min, ["fair", "good", "very_good", "excellent"] as const),
    certification: oneOf(obj.certification, ["used", "cpo", "third_party_certified"] as const),
    title: oneOf(obj.title, ["clean", "salvage", "rebuilt", "unknown"] as const),
    fuel: oneOf(obj.fuel, ["gas", "hybrid", "plug_in_hybrid", "electric", "diesel"] as const),
    doors: toNum(obj.doors),
    drivetrain: toStr(obj.drivetrain),
  };
}

/** 가격 산정·통화에 반드시 필요한 필드 */
// mileage_max는 필수에서 제외 — 없으면 60,000으로 기본 처리(anchor의 마일리지 보정이
// 기본값을 견딤). 사용자가 마일리지를 깜빡해도 세션 생성이 막히지 않게 한다.
// trim은 벤치마크가 정확 매칭을 요구하므로 필수로 유지.
export const REQUIRED_FIELDS: (keyof ExtractedFields)[] = [
  "make",
  "model",
  "year",
  "trim",
  "max_otd",
];

export interface ToSpecResult {
  spec: JobSpec;
  missing: (keyof ExtractedFields)[];
}

/** ExtractedFields → JobSpec 초안 + 부족 필드 목록 (순수 함수, 결정론) */
export function extractedToJobSpec(f: ExtractedFields, specId: string): ToSpecResult {
  const missing = REQUIRED_FIELDS.filter((k) => f[k] === null || f[k] === undefined);

  const max_otd = f.max_otd ?? 0;
  const spec: JobSpec = {
    spec_id: specId,
    vehicle: {
      make: f.make ?? "",
      model: f.model ?? "",
      year: f.year ?? 0,
      trim: f.trim ?? "",
      mileage_max: f.mileage_max ?? 60000,
      condition_min: f.condition_min ?? "good",
      title: f.title ?? "clean",
      certification: f.certification ?? "used",
      ...(f.fuel ? { fuel: f.fuel } : {}),
      ...(f.doors ? { doors: f.doors } : {}),
      ...(f.drivetrain ? { drivetrain: f.drivetrain } : {}),
    },
    budget: {
      max_otd,
      target_otd: f.target_otd ?? (max_otd ? Math.round(max_otd * 0.96) : 0),
    },
    payment: f.payment ?? "cash",
    trade_in: null,
    location: {
      city: f.city ?? "",
      state: f.state ?? "",
      radius_mi: 40,
    },
    date_flex: true,
    confirmed_by_user: false, // 컨펌 라우트에서만 true
  };

  return { spec, missing };
}
