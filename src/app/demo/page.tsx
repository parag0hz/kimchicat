import Link from "next/link";
import { computeAnchor, BENCHMARKS, normalizeQuote, type Quote, type SellerConfig } from "@/core";
import { simulateNegotiation, SELLER_PRESETS, type SimResult } from "@/seller";
import { DEMO_SPEC } from "@/demo/canonical";

export const dynamic = "force-static";

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

interface Row {
  cfg: SellerConfig;
  sim: SimResult;
  quote: Quote;
}

function buildRows(): { anchor: ReturnType<typeof computeAnchor>; rows: Row[]; competitor: number } {
  const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });

  // Phase 1 — 개인 판매자로 경쟁가 확보
  const priv = simulateNegotiation(SELLER_PRESETS.motivated_private!, anchor, {
    best_competitor: null,
    payment: "cash",
  });
  const competitor = priv.final_otd;

  // Phase 2 — 딜러들에게 레버리지
  const order = ["motivated_private", "firm", "lowball_hidden_fees", "upseller"] as const;
  const rows: Row[] = order.map((k) => {
    const cfg = SELLER_PRESETS[k]!;
    const sim =
      k === "motivated_private"
        ? priv
        : simulateNegotiation(cfg, anchor, { best_competitor: competitor, payment: "cash" });
    const last = sim.turns[sim.turns.length - 1]?.seller;
    const line_items = last?.line_items ?? {
      vehicle_price: 0,
      doc_fee: 0,
      add_ons: [],
      warranty: 0,
      taxes_est: 0,
      other_fees: 0,
    };
    const base: Quote = {
      quote_id: "q_" + cfg.seller_id,
      seller_id: cfg.seller_id,
      spec_id: DEMO_SPEC.spec_id,
      line_items,
      otd_total: 0,
      estimate_type: "firm",
      call_outcome: sim.outcome,
    };
    return { cfg, sim, quote: normalizeQuote(base, anchor, DEMO_SPEC) };
  });

  rows.sort((a, b) => a.quote.otd_total - b.quote.otd_total);
  return { anchor, rows, competitor };
}

const FLAG_LABEL: Record<string, string> = {
  below_market_title_risk: "시장 30%↓ 이력 확인",
  excessive_fees: "수수료 과다",
  non_firm_quote: "확정 아님",
  deposit_pressure: "보증금 압박",
  vin_mismatch: "VIN 불일치",
};

export default function DemoPage() {
  const { anchor, rows } = buildRows();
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
    <main className="section container">
      <Link href="/" className="back">
        ← 홈
      </Link>
      <div className="row wrap" style={{ marginTop: 14, marginBottom: 4 }}>
        <div className="eyebrow">5·6단계 · 협상 & 리포트</div>
        <span className="spacer" />
        <span className="badge neutral">오프라인 결정론 시뮬 · 키 불필요</span>
      </div>
      <h1 style={{ fontSize: "2rem" }}>협상 결과 리포트</h1>
      <p className="lead" style={{ marginTop: 10 }}>
        2019 Honda Civic EX 기준, 딜러 3곳 + 개인 판매자에게 buyer 에이전트가 시장가를 레버리지로 협상한 결과입니다.
      </p>

      {/* anchor summary */}
      <div className="row wrap" style={{ gap: 28, marginTop: 22 }}>
        <MiniStat label="공정가 (fair)" value={usd(anchor.market.fair)} />
        <MiniStat label="목표 OTD" value={usd(anchor.target_otd)} good />
        <MiniStat label="red-flag (30%↓)" value={usd(anchor.red_flag_low)} />
      </div>

      {/* recommendation */}
      <div className="card pad-lg" style={{ marginTop: 22 }}>
        <div className="row wrap">
          <div>
            <div className="card-title" style={{ marginBottom: 6 }}>
              추천 딜
            </div>
            <div style={{ fontSize: "1.5rem", fontWeight: 750, letterSpacing: "-0.02em" }}>
              {best.cfg.display_name}
            </div>
            <div className="row wrap" style={{ marginTop: 8, gap: 8 }}>
              <span className="badge good">✓ 최저 OTD</span>
              <span className="badge neutral">{best.quote.vs_market} vs 시장가</span>
              <span className="badge neutral">
                결과: {best.quote.call_outcome === "quote" ? "계약 성사" : best.quote.call_outcome}
              </span>
            </div>
          </div>
          <span className="spacer" />
          <div style={{ textAlign: "right" }}>
            <div className="mono" style={{ fontSize: "2.4rem", fontWeight: 800, letterSpacing: "-0.03em" }}>
              {usd(best.quote.otd_total)}
            </div>
            <div className="mono" style={{ color: "#5fd05f", fontWeight: 700 }}>
              최고 견적 대비 {usd(savings)} 절감
            </div>
          </div>
        </div>
      </div>

      {/* OTD comparison */}
      <div className="card pad-lg" style={{ marginTop: 22 }}>
        <div className="card-title">OTD 비교 · 오프닝 → 최종</div>
        <div className="legend">
          <span className="k">
            <span className="sw" style={{ background: "var(--good)" }} /> 추천(최저)
          </span>
          <span className="k">
            <span className="sw" style={{ background: "var(--c1)" }} /> 최종 OTD
          </span>
          <span className="k">
            <span className="sw" style={{ background: "var(--surface-3)" }} /> 오프닝
          </span>
          <span className="k">
            <span
              style={{ width: 10, height: 12, borderLeft: "2px solid rgba(12,163,12,0.7)" }}
            />{" "}
            목표 OTD ({usd(anchor.target_otd)})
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
                    {r.cfg.type === "private" ? "개인" : "딜러"} · {r.cfg.persona}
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
                    <div className="mv none">↑ {usd(-diff)} 공개</div>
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
        <div className="card-title">항목별 견적 (OTD 정규화)</div>
        <table className="table">
          <thead>
            <tr>
              <th>판매자</th>
              <th className="num">차값</th>
              <th className="num">doc fee</th>
              <th className="num">애드온</th>
              <th className="num">세금</th>
              <th className="num">OTD</th>
              <th className="num">vs 시장가</th>
              <th>플래그</th>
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
        판단(다음 협상 수)은 결정론 룰 엔진 <code>nextMove</code>가, 가격 방어는 seller 엔진의 예약가
        floor가 담당합니다 — 가짜 견적 없이 실제 확보한 경쟁가(개인 판매자 {usd(best.sim.opening_otd)}선)만
        레버리지로 사용. 라이브 음성 통화(ElevenLabs)는 이 로직 위에 얹힙니다.
      </p>
    </main>
  );
}

function MiniStat({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div>
      <div className="small muted">{label}</div>
      <div
        className="mono"
        style={{ fontSize: "1.3rem", fontWeight: 750, color: good ? "#5fd05f" : "var(--ink)" }}
      >
        {value}
      </div>
    </div>
  );
}
