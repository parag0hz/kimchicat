import type { PricingAnchor } from "@/core";
import type { CampaignRow } from "@/seller";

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

/** 협상 리포트 (추천 + OTD 비교 닷플롯 + 항목별 표). /demo 와 /session/[id] 공용. */
export function NegotiationReport({
  anchor,
  rows,
}: {
  anchor: PricingAnchor;
  rows: CampaignRow[];
}) {
  const best = rows[0]!;
  const worst = rows[rows.length - 1]!;
  const savings = worst.quote.otd_total - best.quote.otd_total;

  const finals = rows.map((r) => r.quote.otd_total);
  const openings = rows.map((r) => r.sim.opening_otd);
  const AXIS_MIN = Math.min(...finals, anchor.market.fair) * 0.995;
  const AXIS_MAX = Math.max(...openings, anchor.target_otd) * 1.006;
  const pos = (v: number) =>
    Math.max(1.5, Math.min(98.5, ((v - AXIS_MIN) / (AXIS_MAX - AXIS_MIN)) * 100));

  return (
    <>
      {/* recommendation */}
      <div className="card pad-lg" style={{ marginTop: 22 }}>
        <div className="row wrap">
          <div>
            <div className="card-title" style={{ marginBottom: 6 }}>
              Recommended deal
            </div>
            <div style={{ fontSize: "1.5rem", fontWeight: 750, letterSpacing: "-0.02em" }}>
              {best.cfg.display_name}
            </div>
            <div className="row wrap" style={{ marginTop: 8, gap: 8 }}>
              <span className="badge good">✓ Lowest OTD</span>
              <span className="badge neutral">{best.quote.vs_market} vs market</span>
              <span className="badge neutral">
                {OUTCOME_LABEL[best.quote.call_outcome] ?? best.quote.call_outcome}
              </span>
            </div>
          </div>
          <span className="spacer" />
          <div style={{ textAlign: "right" }}>
            <div
              className="mono"
              style={{ fontSize: "2.4rem", fontWeight: 800, letterSpacing: "-0.03em" }}
            >
              {usd(best.quote.otd_total)}
            </div>
            <div className="mono" style={{ color: "#5fd05f", fontWeight: 700 }}>
              {usd(savings)} saved vs highest quote
            </div>
          </div>
        </div>
      </div>

      {/* OTD comparison */}
      <div className="card pad-lg" style={{ marginTop: 22 }}>
        <div className="card-title">OTD comparison · opening → final</div>
        <div className="legend">
          <span className="k">
            <span className="sw" style={{ background: "var(--good)" }} /> Recommended (lowest)
          </span>
          <span className="k">
            <span className="sw" style={{ background: "var(--c1)" }} /> Final OTD
          </span>
          <span className="k">
            <span className="sw" style={{ background: "var(--surface-3)" }} /> Opening
          </span>
          <span className="k">
            <span
              style={{ width: 10, height: 12, borderLeft: "2px solid rgba(12,163,12,0.7)" }}
            />{" "}
            Engine target ({usd(anchor.target_otd)})
          </span>
        </div>
        <div className="cmp">
          {rows.map((r, i) => {
            const open = r.sim.opening_otd;
            const fin = r.quote.otd_total;
            const rec = i === 0;
            const diff = open - fin;
            return (
              <div className="cmprow" key={r.cfg.seller_id}>
                <div className="who">
                  <div className="name">{r.cfg.display_name}</div>
                  <div className="sub">
                    {r.cfg.type === "private" ? "Private" : "Dealer"} · {r.cfg.persona}
                  </div>
                </div>
                <div className="scale">
                  <div className="axis" />
                  <div className="ref target" style={{ left: pos(anchor.target_otd) + "%" }} />
                  <div className="ref" style={{ left: pos(anchor.market.fair) + "%" }} />
                  <div
                    className="move"
                    style={{
                      left: Math.min(pos(open), pos(fin)) + "%",
                      width: Math.abs(pos(open) - pos(fin)) + "%",
                    }}
                  />
                  <div className="dot open" style={{ left: pos(open) + "%" }} />
                  <div className={`dot${rec ? " rec" : ""}`} style={{ left: pos(fin) + "%" }}>
                    <span className="lab">{usd(fin)}</span>
                  </div>
                </div>
                <div className="end">
                  {diff > 0 ? (
                    <div className="mv">↓ {usd(diff)}</div>
                  ) : diff < 0 ? (
                    <div className="mv none">↑ {usd(-diff)} revealed</div>
                  ) : (
                    <div className="mv none">-</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* details table */}
      <div className="card pad-lg" style={{ marginTop: 22, overflowX: "auto" }}>
        <div className="card-title">Itemized quotes (OTD-normalized)</div>
        <table className="table">
          <thead>
            <tr>
              <th>Seller</th>
              <th className="num">Vehicle</th>
              <th className="num">Doc fee</th>
              <th className="num">Add-ons</th>
              <th className="num">Tax</th>
              <th className="num">OTD</th>
              <th className="num">vs market</th>
              <th>Flags</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const li = r.quote.line_items;
              const addons = li.add_ons.reduce((s, a) => s + a.price, 0);
              return (
                <tr key={r.cfg.seller_id} className={i === 0 ? "rec" : ""}>
                  <td>
                    {i === 0 ? "★ " : ""}
                    {r.cfg.display_name}
                  </td>
                  <td className="num">{usd(li.vehicle_price)}</td>
                  <td className="num">{li.doc_fee ? usd(li.doc_fee) : "-"}</td>
                  <td className="num">{addons ? usd(addons) : "-"}</td>
                  <td className="num">{usd(li.taxes_est)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {usd(r.quote.otd_total)}
                  </td>
                  <td className="num">{r.quote.vs_market}</td>
                  <td>
                    {(r.quote.red_flags ?? []).length === 0 ? (
                      <span className="muted small">-</span>
                    ) : (
                      (r.quote.red_flags ?? []).map((f) => (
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
      </div>

      <p className="small muted" style={{ marginTop: 16 }}>
        The next move is decided by the deterministic rule engine <code>nextMove</code>;
        price is defended by the seller engine&apos;s reservation floor. Leverage uses only
        real collected quotes (the private seller at ~{usd(best.sim.opening_otd)}) — no
        fabricated quotes. Live voice calls (ElevenLabs) sit on top of this logic.
      </p>
    </>
  );
}
