import type { Quote, PricingAnchor } from "@/core";
import type { CallRecord } from "@/store";

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

const FLAG_LABEL: Record<string, string> = {
  below_market_title_risk: "Below market — check history",
  excessive_fees: "Excessive fees",
  non_firm_quote: "Not firm",
  deposit_pressure: "Deposit pressure",
  vin_mismatch: "VIN mismatch",
};

const OUTCOME_LABEL: Record<string, string> = {
  quote: "closed",
  callback: "callback",
  declined: "declined",
};

function titleCase(slug: string): string {
  return slug
    .split(/[_-]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

interface SellerResult {
  sellerId: string;
  label: string;
  opening: Quote; // 첫 로깅 견적 (오프닝 오퍼)
  final: Quote; // 마지막 로깅 견적 (협상 최종)
  count: number;
}

/** 실제 로깅된 견적을 seller별로 묶어 최종 OTD 오름차순 랭킹. */
function rankRealQuotes(quotes: Quote[]): SellerResult[] {
  const bySeller = new Map<string, Quote[]>();
  for (const q of quotes) {
    const arr = bySeller.get(q.seller_id) ?? [];
    arr.push(q);
    bySeller.set(q.seller_id, arr);
  }
  const rows: SellerResult[] = [];
  for (const [sellerId, qs] of bySeller) {
    rows.push({
      sellerId,
      label: titleCase(sellerId),
      opening: qs[0]!,
      final: qs[qs.length - 1]!,
      count: qs.length,
    });
  }
  rows.sort((a, b) => a.final.otd_total - b.final.otd_total);
  return rows;
}

/**
 * 실제 라이브 통화에서 로깅된 견적을 근거로 한 랭킹 리포트.
 * 결정론적 시뮬레이션과 달리 이 표의 모든 숫자는 실제 통화에서 딜러가 말한 값이다.
 */
export function LiveResults({
  quotes,
  anchor,
  calls = [],
}: {
  quotes: Quote[];
  anchor: PricingAnchor;
  calls?: CallRecord[];
}) {
  const rows = rankRealQuotes(quotes);
  if (rows.length === 0) return null;

  const best = rows[0]!;
  const worst = rows[rows.length - 1]!;
  const savings = worst.final.otd_total - best.final.otd_total;
  const anyMovement = rows.some((r) => r.opening.otd_total !== r.final.otd_total);

  return (
    <div style={{ marginTop: 28 }}>
      <div className="row wrap" style={{ marginBottom: 10, alignItems: "baseline" }}>
        <div className="card-title" style={{ marginBottom: 0 }}>
          Live call results · real logged quotes
        </div>
        <span className="spacer" />
        <span className="badge good">
          {rows.length} live call{rows.length > 1 ? "s" : ""} · verbatim
        </span>
      </div>
      <p className="muted small" style={{ marginTop: -2, marginBottom: 14 }}>
        Every number below was stated by a dealer on a real ElevenLabs voice call (AI
        disclosed). Ranked by final out-the-door price — no fabricated quotes.
      </p>

      {/* recommendation */}
      <div className="card pad-lg">
        <div className="row wrap">
          <div>
            <div className="card-title" style={{ marginBottom: 6 }}>
              Best live quote
            </div>
            <div style={{ fontSize: "1.5rem", fontWeight: 750, letterSpacing: "-0.02em" }}>
              {best.label}
            </div>
            <div className="row wrap" style={{ marginTop: 8, gap: 8 }}>
              <span className="badge good">✓ Lowest OTD</span>
              {best.final.vs_market && (
                <span className="badge neutral">{best.final.vs_market} vs market</span>
              )}
              <span className="badge neutral">
                {OUTCOME_LABEL[best.final.call_outcome] ?? best.final.call_outcome}
              </span>
              <span
                className={`badge ${best.final.estimate_type === "firm" ? "neutral" : "warn"}`}
              >
                {best.final.estimate_type === "firm" ? "firm quote" : "subject to inspection"}
              </span>
            </div>
          </div>
          <span className="spacer" />
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, letterSpacing: "-0.03em" }}>
              {usd(best.final.otd_total)}
            </div>
            {savings > 0 && (
              <div className="small muted" style={{ marginTop: 2 }}>
                {usd(savings)} under the highest live quote
              </div>
            )}
          </div>
        </div>
      </div>

      {/* per-seller table */}
      <div className="card pad-lg" style={{ marginTop: 16, overflowX: "auto" }}>
        <div className="card-title">Itemized live quotes (OTD-normalized)</div>
        <table className="table">
          <thead>
            <tr>
              <th>Dealer</th>
              <th className="num">Vehicle</th>
              <th className="num">Doc fee</th>
              <th className="num">Add-ons</th>
              <th className="num">Opening OTD</th>
              <th className="num">Final OTD</th>
              <th className="num">Movement</th>
              <th>Flags</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const li = r.final.line_items;
              const addons = li.add_ons.reduce((s, a) => s + a.price, 0);
              const move = r.opening.otd_total - r.final.otd_total;
              return (
                <tr key={r.sellerId} className={i === 0 ? "rec" : ""}>
                  <td>
                    {i === 0 ? "★ " : ""}
                    {r.label}
                  </td>
                  <td className="num">{usd(li.vehicle_price)}</td>
                  <td className="num">{li.doc_fee ? usd(li.doc_fee) : "-"}</td>
                  <td className="num">{addons ? usd(addons) : "-"}</td>
                  <td className="num">{usd(r.opening.otd_total)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {usd(r.final.otd_total)}
                  </td>
                  <td className="num">
                    {move > 0 ? (
                      <span style={{ color: "var(--good, #4ea172)" }}>↓ {usd(move)}</span>
                    ) : (
                      <span className="muted">-</span>
                    )}
                  </td>
                  <td>
                    {(r.final.red_flags ?? []).length === 0 ? (
                      <span className="muted small">-</span>
                    ) : (
                      (r.final.red_flags ?? []).map((f) => (
                        <span
                          key={f}
                          className={`badge ${f === "excessive_fees" ? "warn" : "critical"}`}
                          style={{ marginRight: 4 }}
                        >
                          {FLAG_LABEL[f] ?? f}
                        </span>
                      ))
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {anyMovement && (
          <p className="small muted" style={{ marginTop: 12 }}>
            Movement = opening offer − final quote, driven in-call by real leverage (cash
            close, competing quotes) — not scripted discounts.
          </p>
        )}
      </div>

      {calls.length > 0 && (
        <div className="card pad-lg" style={{ marginTop: 16 }}>
          <div className="card-title">Call evidence · source transcripts</div>
          <p className="muted small" style={{ marginTop: -4, marginBottom: 12 }}>
            Every ranked quote links to the transcript of the live call it came from — no
            number without a source.
          </p>
          {rows.map((r) => {
            const call = calls.find((c) => c.seller_id === r.sellerId);
            if (!call) return null;
            return (
              <details key={r.sellerId} className="evidence">
                <summary>
                  {r.label} · quote {r.final.quote_id} · {usd(r.final.otd_total)} OTD ·{" "}
                  {call.turns.length} turns
                </summary>
                <div className="chat" style={{ marginTop: 10, marginBottom: 6 }}>
                  {call.turns.map((t, i) => (
                    <div key={i} className={`bubble ${t.role}`}>
                      <span className="who">{t.role === "buyer" ? "Buyer AI" : r.label}</span>
                      <span className="txt">{t.text}</span>
                    </div>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
