/**
 * 콜 리스트 데모 — 샌디에이고 중고차 딜러 조회 후 출력.
 *
 * 실행 (키는 .env 또는 환경변수로):
 *   node --env-file=.env --import tsx scripts/dealers.ts
 *   # 또는
 *   GOOGLE_MAPS_API_KEY=xxxx npx tsx scripts/dealers.ts
 *
 * 인자(선택): 첫 번째 = 도시(기본 "San Diego, CA")
 *   node --env-file=.env --import tsx scripts/dealers.ts "Los Angeles, CA"
 */
import { searchDealers, SAN_DIEGO } from "../src/calllist/index";

const apiKey = process.env.GOOGLE_MAPS_API_KEY;
if (!apiKey) {
  console.error(
    "✗ GOOGLE_MAPS_API_KEY 가 없습니다. .env 에 넣거나 환경변수로 전달하세요.\n" +
      "  예) GOOGLE_MAPS_API_KEY=xxxx npx tsx scripts/dealers.ts"
  );
  process.exit(1);
}

const city = process.argv[2] ?? "San Diego, CA";
const isSanDiego = city.toLowerCase().includes("san diego");

const dealers = await searchDealers(
  {
    query: "used car dealers",
    city,
    ...(isSanDiego ? { locationBias: SAN_DIEGO } : {}),
    maxResults: 20,
  },
  { apiKey }
);

console.log(`\n📞 ${city} — 전화 가능한 딜러 ${dealers.length}곳\n`);
console.table(
  dealers.map((d) => ({
    이름: d.display_name,
    전화: d.phone ?? "-",
    발신: d.phone_e164 ?? "-",
    평점: d.rating ?? "-",
    리뷰: d.rating_count ?? "-",
    주소: d.address,
  }))
);
