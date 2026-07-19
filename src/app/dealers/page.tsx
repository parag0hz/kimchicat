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
        <div className="eyebrow">Step 3 · Call list</div>
        <span className="spacer" />
        {live ? (
          <span className="badge good">✓ Live · Google Places</span>
        ) : (
          <span className="badge warn">Sample data · no key</span>
        )}
      </div>
      <h1 style={{ fontSize: "2rem" }}>San Diego used-car dealers</h1>
      <p className="lead" style={{ marginTop: 10 }}>
        <strong style={{ color: "var(--ink)" }}>{dealers.length}</strong> phone-reachable
        dealers — operational and with a phone number. The Caller agent dials this list in
        parallel.
      </p>
      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 8 }}>
          Live lookup failed → showing sample: {error}
        </p>
      )}

      <div className="card pad-lg" style={{ marginTop: 22, overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Dial (E.164)</th>
              <th className="num">Rating</th>
              <th className="num">Reviews</th>
              <th>Address</th>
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
