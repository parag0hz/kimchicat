import { describe, it, expect } from "vitest";
import {
  slugify,
  toE164,
  placeToDealer,
  parseDealers,
  filterCallable,
  buildTextQuery,
  searchDealers,
  SAN_DIEGO,
  PLACES_FIELD_MASK,
} from "../places";
import type { PlacesSearchResponse } from "../types";
import fixtureJson from "./fixtures/places-sandiego.json";

const fixture = fixtureJson as PlacesSearchResponse;
const places = fixture.places ?? [];

describe("slugify", () => {
  it("소문자·언더스코어 slug", () => {
    expect(slugify("Kearny Mesa Used Cars")).toBe("kearny_mesa_used_cars");
  });
  it("특수문자 제거·트림", () => {
    expect(slugify("Old Town Classics (Closed)")).toBe("old_town_classics_closed");
  });
});

describe("toE164", () => {
  it("국제표기 → +숫자", () => {
    expect(toE164("+1 858-555-0142")).toBe("+18585550142");
  });
  it("빈 값 → null", () => {
    expect(toE164(null)).toBeNull();
    expect(toE164("")).toBeNull();
  });
});

describe("placeToDealer", () => {
  it("Places 1건 → DealerListing 매핑", () => {
    const d = placeToDealer(places[0]!); // Kearny Mesa
    expect(d.place_id).toBe("ChIJsd001KearnyMesa");
    expect(d.seller_id).toBe("dealer_kearny_mesa_used_cars");
    expect(d.display_name).toBe("Kearny Mesa Used Cars");
    expect(d.phone).toBe("(858) 555-0142");
    expect(d.phone_e164).toBe("+18585550142");
    expect(d.location).toEqual({ lat: 32.8231, lng: -117.1543 });
    expect(d.rating).toBe(4.3);
    expect(d.business_status).toBe("OPERATIONAL");
    expect(d.source).toBe("google_places");
  });

  it("전화 없는 곳 → phone/phone_e164 null", () => {
    const elCajon = places.find((p) => p.id === "ChIJsd005ElCajon")!;
    const d = placeToDealer(elCajon);
    expect(d.phone).toBeNull();
    expect(d.phone_e164).toBeNull();
  });
});

describe("parseDealers", () => {
  it("응답의 모든 place 매핑 (필터 전)", () => {
    expect(parseDealers(fixture)).toHaveLength(7);
  });
});

describe("filterCallable", () => {
  it("영업중 + 전화있음 + 중복제거 → 4곳", () => {
    const result = filterCallable(parseDealers(fixture));
    expect(result.map((d) => d.display_name)).toEqual([
      "Kearny Mesa Used Cars",
      "Miramar Auto Outlet",
      "Chula Vista Motors",
      "National City Auto Sales",
    ]);
  });

  it("폐업(CLOSED_PERMANENTLY) 제외", () => {
    const result = filterCallable(parseDealers(fixture));
    expect(result.some((d) => d.business_status !== "OPERATIONAL")).toBe(false);
  });

  it("minRating 적용", () => {
    const result = filterCallable(parseDealers(fixture), { minRating: 4.2 });
    // 4.3(Kearny), 4.5(National) 만 통과
    expect(result.map((d) => d.display_name)).toEqual([
      "Kearny Mesa Used Cars",
      "National City Auto Sales",
    ]);
  });

  it("requirePhone=false 면 전화없는 곳도 포함", () => {
    const result = filterCallable(parseDealers(fixture), { requirePhone: false });
    expect(result.some((d) => d.display_name === "El Cajon Car Center")).toBe(true);
  });
});

describe("buildTextQuery", () => {
  it("city 있으면 '... in <city>'", () => {
    expect(buildTextQuery({ query: "used car dealers", city: "San Diego, CA" })).toBe(
      "used car dealers in San Diego, CA"
    );
  });
  it("기본 쿼리", () => {
    expect(buildTextQuery({})).toBe("used car dealers");
  });
});

describe("searchDealers (fetch 주입)", () => {
  const okFetch = (async () =>
    new Response(JSON.stringify(fixture), {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as unknown as typeof fetch;

  it("응답 파싱 + 필터 → 4곳", async () => {
    const dealers = await searchDealers(
      { city: "San Diego, CA" },
      { apiKey: "TESTKEY", fetchFn: okFetch }
    );
    expect(dealers).toHaveLength(4);
    expect(dealers[0]!.phone_e164).toBe("+18585550142");
  });

  it("요청을 올바르게 구성 (URL·헤더·body)", async () => {
    let captured: { url: unknown; init: RequestInit } | undefined;
    const spy = (async (url: unknown, init: RequestInit) => {
      captured = { url, init };
      return new Response(JSON.stringify({ places: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    await searchDealers(
      { query: "used car dealers", city: "San Diego, CA", locationBias: SAN_DIEGO },
      { apiKey: "KEY123", fetchFn: spy }
    );

    expect(captured).toBeDefined();
    expect(String(captured!.url)).toContain("places:searchText");
    const headers = captured!.init.headers as Record<string, string>;
    expect(headers["X-Goog-Api-Key"]).toBe("KEY123");
    expect(headers["X-Goog-FieldMask"]).toBe(PLACES_FIELD_MASK);
    expect(headers["X-Goog-FieldMask"]).toContain("places.nationalPhoneNumber");

    const body = JSON.parse(captured!.init.body as string);
    expect(body.textQuery).toBe("used car dealers in San Diego, CA");
    expect(body.locationBias.circle.center.latitude).toBeCloseTo(32.7157, 3);
    expect(body.locationBias.circle.radius).toBe(SAN_DIEGO.radiusM);
  });

  it("응답 실패(!ok) → throw", async () => {
    const errFetch = (async () =>
      new Response("permission denied", { status: 403 })) as unknown as typeof fetch;
    await expect(
      searchDealers({ city: "San Diego, CA" }, { apiKey: "x", fetchFn: errFetch })
    ).rejects.toThrow(/403/);
  });
});
