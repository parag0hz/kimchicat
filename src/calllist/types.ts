// 콜 리스트 (플로우 3단계): Google Places API (New) v1 → 딜러 연락처 구조화.
// 4단계 Caller가 이 목록으로 실제 전화를 건다.

/** 우리 스키마 — Caller가 필요로 하는 딜러 연락처 1건 */
export interface DealerListing {
  place_id: string; // Google place id (고유·dedup 키)
  seller_id: string; // 다운스트림(quote 등)용 읽기 쉬운 slug
  display_name: string;
  phone: string | null; // 표시용 (national 우선)
  phone_e164: string | null; // 발신용 (+국가코드, Twilio 등)
  address: string;
  location: { lat: number; lng: number } | null;
  rating?: number;
  rating_count?: number;
  business_status?: string; // "OPERATIONAL" | "CLOSED_TEMPORARILY" | "CLOSED_PERMANENTLY"
  website: string | null;
  maps_uri: string | null;
  types: string[];
  source: "google_places";
}

// ── Google Places API (New) v1 응답 부분 타입 (필요 필드만) ──
// FieldMask로 요청한 필드만 내려온다.

export interface PlacesLocalizedText {
  text: string;
  languageCode?: string;
}

export interface PlacesLatLng {
  latitude: number;
  longitude: number;
}

export interface PlacesApiPlace {
  id: string;
  displayName?: PlacesLocalizedText;
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  location?: PlacesLatLng;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  types?: string[];
}

export interface PlacesSearchResponse {
  places?: PlacesApiPlace[];
  nextPageToken?: string;
}

export interface FilterOptions {
  requirePhone?: boolean; // 기본 true — 전화 못 걸면 Caller 무용
  onlyOperational?: boolean; // 기본 true
  minRating?: number;
}

export interface SearchDealersParams {
  query?: string; // 기본 "used car dealers"
  city?: string; // 예: "San Diego, CA"
  locationBias?: { lat: number; lng: number; radiusM: number };
  maxResults?: number; // 기본 20 (v1 단일 페이지 최대)
  languageCode?: string; // 기본 "en"
  filter?: FilterOptions;
}

export interface SearchDealersDeps {
  apiKey: string;
  fetchFn?: typeof fetch; // 주입 가능 (테스트용)
}
