import type { DealerListing, PlacesSearchResponse } from "./types";
import { parseDealers, filterCallable } from "./places";
import raw from "./data/sample-sandiego.json";

/** 샘플 Places 응답 (San Diego). 키 없이 화면/데모 확인용. */
export const SAMPLE_PLACES = raw as PlacesSearchResponse;

/** 샘플 응답을 파싱·필터한 딜러 목록 (실제 API와 동일 파이프라인) */
export function sampleDealers(): DealerListing[] {
  return filterCallable(parseDealers(SAMPLE_PLACES));
}
