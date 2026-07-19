import { describe, it, expect } from "vitest";
import { computeAnchor, BENCHMARKS } from "@/core";
import { DEMO_SPEC } from "@/demo/canonical";
import { createSession } from "@/store";
import {
  logQuote,
  lookupMarketPrice,
  getCompetingBest,
  flagRedflag,
  handleToolCall,
} from "../tools";

const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });
const newSession = () => createSession(DEMO_SPEC, anchor).id;

describe("lookup_market_price", () => {
  it("anchor 요약 반환", () => {
    const out = lookupMarketPrice(newSession());
    expect(out.isError).toBe(false);
    expect(out.result).toContain("$17,400"); // fair
    expect(out.result).toContain("$18,200"); // target
  });
});

describe("log_quote → OTD 정규화 + red-flag", () => {
  it("정상 견적: OTD·vs_market 요약, 플래그 없음", () => {
    const id = newSession();
    const out = logQuote(id, {
      seller_name: "Firm Motors",
      vehicle_price: 16900,
      doc_fee: 799,
      taxes_est: 1200,
    });
    // 16900+799+1200 = 18899, (18899-17400)/17400 = +9%
    expect(out.result).toContain("$18,899");
    expect(out.result).toContain("+9%");
    expect(out.result).not.toContain("Flags");
  });

  it("과다 수수료 견적 → excessive_fees 플래그", () => {
    const id = newSession();
    const out = logQuote(id, {
      seller_name: "Sunrise Auto",
      vehicle_price: 16900,
      doc_fee: 899,
      add_ons: [
        { name: "paint", price: 1500 },
        { name: "vin", price: 399 },
        { name: "nitrogen", price: 199 },
      ],
      taxes_est: 1200,
    });
    expect(out.result).toContain("Flags: excessive_fees");
  });

  it("문자열 금액도 파싱 ($18k, 52,000)", () => {
    const id = newSession();
    const out = logQuote(id, { seller_name: "X", vehicle_price: "$16k", taxes_est: "1,200" });
    expect(out.result).toContain("$17,200"); // 16000 + 1200
  });
});

describe("get_competing_best — 레버리지(실제 견적만)", () => {
  it("자기 제외 최저 OTD", () => {
    const id = newSession();
    logQuote(id, { seller_id: "firm", vehicle_price: 16900, doc_fee: 799, taxes_est: 1200 }); // 18899
    logQuote(id, { seller_id: "private_seller", vehicle_price: 16400, taxes_est: 1200 }); // 17600
    const out = getCompetingBest(id, { exclude_seller_id: "firm" });
    expect(out.result).toContain("$17,600");
    expect(out.result).toContain("private_seller");
  });

  it("견적 없으면 안내", () => {
    expect(getCompetingBest(newSession()).result).toContain("No competing quotes");
  });
});

describe("flag_redflag & dispatch", () => {
  it("최근 견적 red-flag 재실행", () => {
    const id = newSession();
    logQuote(id, {
      seller_id: "low",
      vehicle_price: 16900,
      doc_fee: 899,
      add_ons: [{ name: "paint", price: 2098 }],
      taxes_est: 1200,
    });
    expect(flagRedflag(id).result).toContain("excessive_fees");
  });

  it("handleToolCall 디스패치", () => {
    const id = newSession();
    expect(handleToolCall(id, "lookup_market_price", {}).result).toContain("$17,400");
    expect(handleToolCall(id, "nope", {}).isError).toBe(true);
  });

  it("없는 세션 → 에러", () => {
    expect(logQuote("bad_id", {}).isError).toBe(true);
  });
});
