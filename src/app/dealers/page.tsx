import Link from "next/link";
import {
  searchDealers,
  sampleDealers,
  SAN_DIEGO,
  type DealerListing,
} from "@/calllist";

// 매 요청마다 조회 (캐시하지 않음)
export const dynamic = "force-dynamic";

interface LoadResult {
  dealers: DealerListing[];
  live: boolean;
  error?: string;
}

async function loadDealers(): Promise<LoadResult> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return { dealers: sampleDealers(), live: false };
  }
  try {
    const dealers = await searchDealers(
      { query: "used car dealers", city: "San Diego, CA", locationBias: SAN_DIEGO, maxResults: 20 },
      { apiKey }
    );
    return { dealers, live: true };
  } catch (e) {
    // 키가 잘못됐거나 API 오류 → 샘플로 폴백 (화면은 항상 뜨게)
    return {
      dealers: sampleDealers(),
      live: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

export default async function DealersPage() {
  const { dealers, live, error } = await loadDealers();

  return (
    <main className="section container">
      <Link href="/" className="back">
        ← 홈
      </Link>
      <div className="row wrap" style={{ marginTop: 14, marginBottom: 4 }}>
        <div className="eyebrow">3단계 · 콜 리스트</div>
        <span className="spacer" />
        {live ? (
          <span className="badge good">✓ 실시간 · Google Places</span>
        ) : (
          <span className="badge warn">샘플 데이터 · 키 없음</span>
        )}
      </div>
      <h1 style={{ fontSize: "2rem" }}>San Diego 중고차 딜러</h1>
      <p className="lead" style={{ marginTop: 10 }}>
        전화 가능한 딜러 <strong style={{ color: "var(--ink)" }}>{dealers.length}곳</strong> — 영업중 +
        전화번호 있음. Caller 에이전트가 이 목록으로 병렬 통화합니다.
      </p>
      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 8 }}>
          실시간 조회 실패 → 샘플로 대체: {error}
        </p>
      )}

      <div className="card pad-lg" style={{ marginTop: 22, overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>이름</th>
              <th>전화</th>
              <th>발신(E.164)</th>
              <th className="num">평점</th>
              <th className="num">리뷰</th>
              <th>주소</th>
            </tr>
          </thead>
          <tbody>
            {dealers.map((d) => (
              <tr key={d.place_id}>
                <td style={{ fontWeight: 600 }}>{d.display_name}</td>
                <td className="mono">{d.phone ?? "-"}</td>
                <td className="mono muted">{d.phone_e164 ?? "-"}</td>
                <td className="num">{d.rating ?? "-"}</td>
                <td className="num muted">{d.rating_count ?? "-"}</td>
                <td className="muted small">{d.address}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
