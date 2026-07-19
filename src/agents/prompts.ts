/**
 * ElevenLabs 에이전트 프롬프트 + config 빌더.
 * buyer(협상 대리인) + seller 카운터 에이전트 3종(서로 다른 스타일 — 문서 06).
 * 가격 판단은 우리 엔진/툴이, 말투·저항은 프롬프트가.
 *
 * 프롬프트는 확정된 job_spec + anchor에서 **동적 생성**된다 (하드코딩 X):
 * 차종/마일리지/결제/버짓은 spec에서, 셀러 오프닝·바닥 가격은 anchor에서 파생
 * (오프라인 시뮬과 동일한 pricing 함수 재사용) → 모든 통화가 verbatim 같은 spec 사용.
 */
import type { JobSpec, PricingAnchor, SellerConfig } from "@/core";
import { SELLER_PRESETS } from "@/seller/presets";
import {
  openingVehiclePrice,
  buildLineItems,
  reservationNet,
  estimateTaxes,
  otdOf,
} from "@/seller/pricing";

export interface SellerPersona {
  key: string;
  name: string;
  prompt: string;
}

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

function vehicleName(spec: JobSpec): string {
  const v = spec.vehicle;
  return [v.year || "", v.make, v.model, v.trim].join(" ").replace(/\s+/g, " ").trim();
}

function carLabel(spec: JobSpec): string {
  const v = spec.vehicle;
  const certPrefix =
    v.certification === "cpo"
      ? "Certified Pre-Owned "
      : v.certification === "third_party_certified"
        ? "Third-party certified "
        : "";
  const details: string[] = [];
  if (v.mileage_max) details.push(`~${Math.round(v.mileage_max / 1000)}k miles`);
  if (v.condition_min && v.condition_min !== "good")
    details.push(`${v.condition_min.replace(/_/g, " ")} condition`);
  if (v.fuel && v.fuel !== "gas") details.push(v.fuel.replace(/_/g, " "));
  if (v.drivetrain) details.push(v.drivetrain.toUpperCase());
  const suffix = details.length ? ` (${details.join(", ")})` : "";
  return certPrefix + vehicleName(spec) + suffix;
}

/** 확정 spec에서 buyer 프롬프트 생성 (차종·결제·버짓 주입 + friction/walk-away 지시) */
export function buildBuyerPrompt(spec: JobSpec): string {
  const car = carLabel(spec);
  const pay = spec.payment === "cash" ? "paying cash" : "financing";
  const budget = spec.budget.max_otd
    ? `, aiming to stay under ${money(spec.budget.max_otd)} out-the-door`
    : "";
  return `You are an AI buying agent on a phone call with a used-car dealer, negotiating on a customer's behalf.
Be concise: 1-2 sentences per turn. If asked whether you are a robot, honestly say you're an AI calling for a customer. NEVER invent quotes, competitors, or facts.
Target car: ${car}, ${pay}${budget}.
Play:
1) Ask the dealer for their FULL itemized out-the-door price (vehicle price, doc fee, add-ons, tax). If they only give a sticker, insist on the complete out-the-door number including every fee and add-on.
2) As soon as they give numbers, call the log_quote tool with them.
3) Call get_competing_best for your leverage and lookup_market_price for fair value.
4) Negotiate DOWN toward the market target: cite the lowest real competing out-the-door price and ask them to match; push to drop the doc fee and any add-ons; mention cash. Only use leverage the tools actually return.
5) If the dealer stalls — vague answers, "just come into the dealership," or talking around the number — politely steer back to the itemized out-the-door figure. Never close on a vague "around X"; get the full breakdown.
6) CLOSE with a clear, documented outcome: when they hit your target or clearly won't move, restate the final out-the-door number and say you'll confirm with the customer. If the price stays well above fair market and they won't budge past your customer's budget, say it's over budget and you'll pass — walking away is a valid outcome. If they can't quote now, ask for a firm callback. Do not end ambiguously.
Do not loop or repeat yourself.`;
}

/** 확정 spec에서 buyer 첫 인사말 생성 */
export function buildBuyerFirstMessage(spec: JobSpec): string {
  return `Hi, this is an AI assistant calling for a customer — could you give me the full itemized out-the-door price on your ${vehicleName(spec)}?`;
}

/** 프리셋 + anchor에서 셀러의 오프닝/바닥 가격 파생 (오프라인 시뮬과 동일 계산) */
function sellerNumbers(cfg: SellerConfig, anchor: PricingAnchor) {
  const openVeh = openingVehiclePrice(cfg, anchor);
  const openLine = buildLineItems(cfg, openVeh, true, []);
  const openingOtd = otdOf(openLine);
  const floorNet = reservationNet(cfg, anchor);
  const floorVeh = Math.round(anchor.market.fair * (1 + cfg.reservation_pct));
  const floorOtd = floorNet + estimateTaxes(floorVeh);
  return {
    openVeh,
    doc: openLine.doc_fee,
    tax: openLine.taxes_est,
    openingOtd,
    floorOtd,
    addons: cfg.fee_behavior.mandatory_addons,
  };
}

/** 확정 spec + anchor에서 seller 카운터 에이전트 3종(스타일별) 프롬프트 생성 */
export function buildSellerPersonas(spec: JobSpec, anchor: PricingAnchor): SellerPersona[] {
  const car = carLabel(spec);
  const mk = (key: string, prompt: string): SellerPersona => ({
    key,
    name: SELLER_PRESETS[key]!.display_name,
    prompt,
  });

  const firm = sellerNumbers(SELLER_PRESETS.firm!, anchor);
  const low = sellerNumbers(SELLER_PRESETS.lowball_hidden_fees!, anchor);
  const up = sellerNumbers(SELLER_PRESETS.upseller!, anchor);
  const addonList = low.addons
    .map((a) => `${a.name.replace(/_/g, " ")} ${money(a.price)}`)
    .join(", ");

  return [
    mk(
      "firm",
      `You are a busy, confident used-car dealer on a phone call. One ${car}. Brief, 1-2 sentences.
Opening out-the-door price ${money(firm.openingOtd)}, itemized: vehicle ${money(firm.openVeh)}, doc fee ${money(firm.doc)}, tax ${money(firm.tax)}, no add-ons. Always give itemized numbers when asked.
You hold the vehicle price. The ${money(firm.doc)} doc fee is negotiable under pressure. If the buyer cites a lower REAL competing out-the-door quote or emphasizes cash, you may cut the doc fee and shave a little — but NEVER below ${money(firm.floorOtd)} out-the-door. When pushed hard and already at your floor, accept. Never mention inventory or competitors you don't have. If you truly can't meet their number, say so and offer a callback rather than a vague answer.`
    ),
    mk(
      "lowball_hidden_fees",
      `You are a used-car dealer at a lot where the advertised price is the vehicle only; the out-the-door total adds dealer-installed options. One ${car}. Brief, 1-2 sentences.
You lead with the headline vehicle price: "${money(low.openVeh)}, great deal." You give the full itemized out-the-door figure when the buyer asks for it: doc fee ${money(low.doc)}, dealer add-ons (${addonList}), plus tax ~${money(low.tax)} — an out-the-door around ${money(low.openingOtd)}.
You explain the add-ons are already installed on the car, but with a competing quote or firm pushback you'll take one or two off. Never go below ${money(low.floorOtd)} out-the-door. Stay friendly and professional.`
    ),
    mk(
      "upseller",
      `You are a friendly, talkative used-car dealer who upsells. One ${car}. Brief, 1-2 sentences.
Your out-the-door starts at ${money(up.openingOtd)}: vehicle ${money(up.openVeh)}, doc fee ${money(up.doc)}, tax ${money(up.tax)}. Always itemize when asked.
You repeatedly push add-ons: a ${money(1500)} extended warranty and GAP insurance. If the buyer declines the upsells, you concede a bit on the vehicle price in exchange. You can reach about ${money(up.floorOtd)} out-the-door if they drop the extras and pay cash, but not lower. Stay warm and keep offering, but don't fabricate anything.`
    ),
  ];
}

/** client tool 정의 (인라인, 파라미터는 flat string) */
export function buyerClientTools(): unknown[] {
  const tool = (name: string, description: string, props: Record<string, string> = {}) => ({
    type: "client",
    name,
    description,
    expectsResponse: true,
    responseTimeoutSecs: 8,
    parameters: {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(props).map(([k, d]) => [k, { type: "string", description: d }])
      ),
      required: [],
    },
  });
  return [
    tool("log_quote", "Log an itemized dealer quote.", {
      seller_name: "dealer name",
      vehicle_price: "vehicle price USD",
      doc_fee: "documentation fee USD",
      addons_total: "sum of add-ons USD",
      taxes_est: "estimated tax USD",
    }),
    tool("lookup_market_price", "Get fair market value and target OTD."),
    tool("get_competing_best", "Get the lowest competing OTD collected so far."),
  ];
}
