import type { Quote, LineItems, EstimateType, CallOutcome } from "@/core";
import { normalizeQuote, detectRedFlags } from "@/core";
import { getSession, getQuotes, addQuote } from "@/store";

/**
 * MCP 툴 핸들러 — buyer 에이전트가 통화 중 client tool로 호출한다.
 * 전부 결정론(core + 세션 store 위). 판단은 core가, 표현은 에이전트가.
 */

export interface ToolOutput {
  result: string; // 에이전트에 돌려줄 문자열 (client_tool_result.result)
  isError: boolean;
}

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const ok = (result: string): ToolOutput => ({ result, isError: false });
const err = (result: string): ToolOutput => ({ result, isError: true });

/** 문자열/숫자 관대 파싱 ("$18k","18,200" → 18200) */
function num(v: unknown): number {
  if (typeof v === "number" && !Number.isNaN(v)) return Math.round(v);
  if (typeof v === "string") {
    const s = v.toLowerCase().replace(/[,$\s]/g, "");
    const k = s.match(/^(\d+(?:\.\d+)?)k$/);
    if (k?.[1]) return Math.round(parseFloat(k[1]) * 1000);
    const n = parseFloat(s);
    return Number.isNaN(n) ? 0 : Math.round(n);
  }
  return 0;
}

function slug(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "dealer";
}

export interface LogQuoteParams {
  seller_id?: string;
  seller_name?: string;
  vehicle_price?: unknown;
  doc_fee?: unknown;
  add_ons?: { name?: string; price?: unknown }[];
  /** 에이전트 편의: 강제옵션/애드온 합계 (배열 대신 단일 숫자) */
  addons_total?: unknown;
  warranty?: unknown;
  taxes_est?: unknown;
  other_fees?: unknown;
  estimate_type?: EstimateType;
  call_outcome?: CallOutcome;
}

/** log_quote — 항목별 견적을 OTD 정규화해 세션에 기록 */
export function logQuote(sessionId: string, p: LogQuoteParams): ToolOutput {
  const s = getSession(sessionId);
  if (!s) return err("session not found");

  const addOns = (p.add_ons ?? []).map((a) => ({
    name: String(a?.name ?? "add_on"),
    price: num(a?.price),
  }));
  const addonsTotal = num(p.addons_total);
  if (addOns.length === 0 && addonsTotal > 0) {
    addOns.push({ name: "add_ons", price: addonsTotal });
  }

  const line_items: LineItems = {
    vehicle_price: num(p.vehicle_price),
    doc_fee: num(p.doc_fee),
    add_ons: addOns,
    warranty: num(p.warranty),
    taxes_est: num(p.taxes_est),
    other_fees: num(p.other_fees),
  };

  const seller_id = p.seller_id ?? slug(p.seller_name ?? "dealer");
  const quote: Quote = {
    quote_id: "q_" + (getQuotes(sessionId).length + 1),
    seller_id,
    spec_id: s.spec.spec_id,
    line_items,
    otd_total: 0,
    estimate_type: p.estimate_type ?? "firm",
    call_outcome: p.call_outcome ?? "quote",
    // 출처 추적: 이 견적이 나온 통화 전사(saveCall이 같은 seller_id로 저장)를 가리킴
    evidence: { transcript_ref: seller_id },
  };
  const normalized = normalizeQuote(quote, s.anchor, s.spec);
  addQuote(sessionId, normalized);

  const flags = normalized.red_flags ?? [];
  return ok(
    `Logged quote ${normalized.quote_id} from ${quote.seller_id}: OTD ${usd(normalized.otd_total)} (${normalized.vs_market} vs market)` +
      (flags.length ? `. Flags: ${flags.join(", ")}` : "") +
      "."
  );
}

/** lookup_market_price — 세션 anchor(시장가·목표·red-flag) 반환 */
export function lookupMarketPrice(sessionId: string): ToolOutput {
  const s = getSession(sessionId);
  if (!s) return err("session not found");
  const a = s.anchor;
  return ok(
    `Market fair value ${usd(a.market.fair)}; target OTD ${usd(a.target_otd)} or below; walk-away ${usd(
      a.walk_away
    )}; treat below ${usd(a.red_flag_low)} as a red flag.`
  );
}

/** get_competing_best — 현재까지 확보한 최저 경쟁 OTD (레버리지, 실제 견적만) */
export function getCompetingBest(
  sessionId: string,
  p: { exclude_seller_id?: string } = {}
): ToolOutput {
  const quotes = getQuotes(sessionId).filter(
    (q) => q.seller_id !== p.exclude_seller_id && q.call_outcome === "quote"
  );
  if (quotes.length === 0) return ok("No competing quotes collected yet.");
  const best = quotes.reduce((a, b) => (b.otd_total < a.otd_total ? b : a));
  return ok(`Best competing OTD so far: ${usd(best.otd_total)} from ${best.seller_id}.`);
}

/** flag_redflag — 지정(또는 최근) 견적의 red-flag 재실행 */
export function flagRedflag(sessionId: string, p: { quote_id?: string } = {}): ToolOutput {
  const s = getSession(sessionId);
  if (!s) return err("session not found");
  const quotes = getQuotes(sessionId);
  const q = p.quote_id ? quotes.find((x) => x.quote_id === p.quote_id) : quotes[quotes.length - 1];
  if (!q) return ok("No quote to check yet.");
  const flags = detectRedFlags(q, s.anchor, { spec: s.spec });
  return ok(flags.length ? `Red flags on ${q.quote_id}: ${flags.join(", ")}.` : `No red flags on ${q.quote_id}.`);
}

export const MCP_TOOL_NAMES = [
  "log_quote",
  "lookup_market_price",
  "get_competing_best",
  "flag_redflag",
] as const;

/** 툴 이름 + 파라미터 → 핸들러 디스패치 (WS client_tool_call에서 호출) */
export function handleToolCall(
  sessionId: string,
  toolName: string,
  params: Record<string, unknown>
): ToolOutput {
  switch (toolName) {
    case "log_quote":
      return logQuote(sessionId, params as LogQuoteParams);
    case "lookup_market_price":
      return lookupMarketPrice(sessionId);
    case "get_competing_best":
      return getCompetingBest(sessionId, params as { exclude_seller_id?: string });
    case "flag_redflag":
      return flagRedflag(sessionId, params as { quote_id?: string });
    default:
      return err(`unknown tool: ${toolName}`);
  }
}
