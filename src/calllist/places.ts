import type {
  DealerListing,
  FilterOptions,
  PlacesApiPlace,
  PlacesSearchResponse,
  SearchDealersDeps,
  SearchDealersParams,
} from "./types";

/** 샌디에이고 중심 좌표 (locationBias 기본값) */
export const SAN_DIEGO = { lat: 32.7157, lng: -117.1611, radiusM: 25000 } as const;

const PLACES_TEXT_SEARCH_URL =
  "https://places.googleapis.com/v1/places:searchText";

/**
 * FieldMask — 요청할 필드만 명시(비용 최적화 + 필수).
 * 주의: 전화번호(nationalPhoneNumber 등)는 상위 과금 SKU. 데모엔 무방하나 인지할 것.
 */
export const PLACES_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.businessStatus",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.types",
].join(",");

/** 이름 → slug (seller_id용) */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** 전화번호 문자열 → E.164 근사 ("+" + 숫자만). 발신용. */
export function toE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  return digits ? `+${digits}` : null;
}

/** Places 1건 → DealerListing (순수 매핑) */
export function placeToDealer(place: PlacesApiPlace): DealerListing {
  const name = place.displayName?.text ?? "";
  const slug = slugify(name);
  const national = place.nationalPhoneNumber ?? null;
  const intl = place.internationalPhoneNumber ?? null;

  return {
    place_id: place.id,
    seller_id: slug ? `dealer_${slug}` : `dealer_${place.id}`,
    display_name: name,
    phone: national ?? intl,
    phone_e164: toE164(intl ?? national),
    address: place.formattedAddress ?? "",
    location: place.location
      ? { lat: place.location.latitude, lng: place.location.longitude }
      : null,
    ...(place.rating !== undefined ? { rating: place.rating } : {}),
    ...(place.userRatingCount !== undefined
      ? { rating_count: place.userRatingCount }
      : {}),
    ...(place.businessStatus !== undefined
      ? { business_status: place.businessStatus }
      : {}),
    website: place.websiteUri ?? null,
    maps_uri: place.googleMapsUri ?? null,
    types: place.types ?? [],
    source: "google_places",
  };
}

/** 응답 전체 → DealerListing[] (필터 전) */
export function parseDealers(response: PlacesSearchResponse): DealerListing[] {
  return (response.places ?? []).map(placeToDealer);
}

/**
 * 전화 가능한 딜러만 남기기:
 * - onlyOperational (기본 true): OPERATIONAL 아니면 제외
 * - requirePhone (기본 true): 전화번호 없으면 제외 (Caller 무용)
 * - minRating: 있으면 그 미만 제외
 * - place_id 기준 중복 제거
 */
export function filterCallable(
  dealers: DealerListing[],
  opts: FilterOptions = {}
): DealerListing[] {
  const { requirePhone = true, onlyOperational = true, minRating } = opts;
  const seen = new Set<string>();
  const out: DealerListing[] = [];

  for (const d of dealers) {
    if (seen.has(d.place_id)) continue;
    if (
      onlyOperational &&
      d.business_status !== undefined &&
      d.business_status !== "OPERATIONAL"
    ) {
      continue;
    }
    if (requirePhone && !d.phone) continue;
    if (minRating !== undefined && (d.rating ?? 0) < minRating) continue;
    seen.add(d.place_id);
    out.push(d);
  }
  return out;
}

/** textQuery 조립: "used car dealers in San Diego, CA" */
export function buildTextQuery(params: SearchDealersParams): string {
  const base = params.query?.trim() || "used car dealers";
  const city = params.city?.trim();
  return city ? `${base} in ${city}` : base;
}

/**
 * Google Places API (New) v1 Text Search로 딜러 목록 조회 → 정규화·필터.
 * I/O는 이 함수에만. fetchFn 주입으로 테스트 가능.
 */
export async function searchDealers(
  params: SearchDealersParams,
  deps: SearchDealersDeps
): Promise<DealerListing[]> {
  const fetchFn = deps.fetchFn ?? fetch;

  const body: Record<string, unknown> = {
    textQuery: buildTextQuery(params),
    maxResultCount: params.maxResults ?? 20,
    languageCode: params.languageCode ?? "en",
  };
  if (params.locationBias) {
    body.locationBias = {
      circle: {
        center: {
          latitude: params.locationBias.lat,
          longitude: params.locationBias.lng,
        },
        radius: params.locationBias.radiusM,
      },
    };
  }

  const res = await fetchFn(PLACES_TEXT_SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": deps.apiKey,
      "X-Goog-FieldMask": PLACES_FIELD_MASK,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Places API 오류 ${res.status}: ${detail}`);
  }

  const json = (await res.json()) as PlacesSearchResponse;
  return filterCallable(parseDealers(json), params.filter);
}
