"use client";

import { useState } from "react";
import Link from "next/link";
import type { JobSpec, PricingAnchor } from "@/core";
import { VoiceIntake } from "../_components/VoiceIntake";

interface IntakeResult {
  spec: JobSpec;
  missing: string[];
  anchor: PricingAnchor | null;
  priceable: boolean;
  sessionId?: string | null;
  model?: string;
}

const EXAMPLE =
  "2019 Honda Civic EX, around 52,000 miles, clean title. Budget up to $18,000 out the door, paying cash. Looking in San Diego, CA.";

const usd = (n: number) => "$" + n.toLocaleString("en-US");
const pct = (v: number, min: number, max: number) =>
  Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));

export default function IntakePage() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<IntakeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const r = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await r.json();
      if (!r.ok) setError(data.error ?? "Analysis failed");
      else setResult(data as IntakeResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="section container">
      <Link href="/" className="back">
        ← Home
      </Link>
      <div className="eyebrow" style={{ marginTop: 14 }}>
        Step 1 · Intake
      </div>
      <h1 style={{ fontSize: "2rem", marginTop: 8 }}>Tell us what car you want</h1>
      <p className="lead" style={{ marginTop: 10 }}>
        Speak your requirements to the voice agent — or type them — and we structure it into
        a <strong style={{ color: "var(--ink)" }}>job_spec</strong>.
      </p>

      <div style={{ marginTop: 24 }}>
        <VoiceIntake />
      </div>

      <div className="row" style={{ margin: "26px 0 0", alignItems: "center" }}>
        <span className="hairline" style={{ flex: 1 }} />
        <span className="small muted" style={{ padding: "0 12px" }}>
          or type it
        </span>
        <span className="hairline" style={{ flex: 1 }} />
      </div>

      <div className="card pad-lg" style={{ marginTop: 20 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="card-title" style={{ margin: 0 }}>
            Listing / request text
          </span>
          <span className="spacer" />
          <button className="btn ghost sm" onClick={() => setText(EXAMPLE)}>
            Fill example
          </button>
        </div>
        <textarea
          rows={5}
          value={text}
          placeholder="e.g. 2019 Honda Civic EX, 52k miles, budget $18k OTD, cash, San Diego..."
          onChange={(e) => setText(e.target.value)}
        />
        <div className="row" style={{ marginTop: 14 }}>
          <button
            className="btn primary"
            disabled={loading || !text.trim()}
            onClick={analyze}
          >
            {loading ? "Analyzing…" : "Analyze"}
          </button>
          {result?.model && <span className="small muted">via {result.model}</span>}
        </div>
        {error && (
          <p className="small" style={{ color: "#e87a7a", marginTop: 12 }}>
            ✗ {error}
          </p>
        )}
      </div>

      {result && <ResultView r={result} />}
    </main>
  );
}

function ResultView({ r }: { r: IntakeResult }) {
  const s = r.spec;
  const v = s.vehicle;
  return (
    <>
      <div className="row" style={{ margin: "32px 0 14px" }}>
        <h2>Structured job_spec</h2>
        <span className="spacer" />
        {r.missing.length === 0 ? (
          <span className="badge good">✓ All required fields</span>
        ) : (
          <span className="badge warn">Missing: {r.missing.join(", ")}</span>
        )}
      </div>

      <div className="speclist">
        <Cell k="Vehicle" v={`${v.year || "?"} ${v.make} ${v.model} ${v.trim}`.trim()} />
        <Cell
          k="Max mileage"
          v={v.mileage_max ? v.mileage_max.toLocaleString() + " mi" : "-"}
        />
        <Cell k="Budget (max OTD)" v={s.budget.max_otd ? usd(s.budget.max_otd) : "-"} />
        <Cell k="Target OTD" v={s.budget.target_otd ? usd(s.budget.target_otd) : "-"} />
        <Cell k="Payment" v={s.payment === "cash" ? "Cash" : "Finance"} />
        <Cell
          k="Location"
          v={[s.location.city, s.location.state].filter(Boolean).join(", ") || "-"}
        />
        <Cell k="Condition" v={(v.condition_min ?? "good").replace(/_/g, " ")} />
        <Cell
          k="Listing"
          v={
            v.certification === "cpo"
              ? "Certified Pre-Owned"
              : v.certification === "third_party_certified"
                ? "Third-party certified"
                : "Used"
          }
        />
        {(v.fuel || v.doors || v.drivetrain) && (
          <Cell
            k="Specs"
            v={
              [
                v.fuel ? v.fuel.replace(/_/g, " ") : null,
                v.doors ? `${v.doors}-door` : null,
                v.drivetrain ? v.drivetrain.toUpperCase() : null,
              ]
                .filter(Boolean)
                .join(" · ") || "-"
            }
          />
        )}
        <Cell k="Status" v="Unconfirmed (needs approval)" />
      </div>

      {r.anchor ? (
        <AnchorView a={r.anchor} />
      ) : (
        <div className="card" style={{ marginTop: 20 }}>
          <span className="badge warn">No market benchmark</span>
          <p className="small muted" style={{ marginTop: 10 }}>
            This model isn't in the demo benchmark set (5 vehicles), so no Pricing Anchor
            could be computed. Try the example (2019 Honda Civic EX).
          </p>
        </div>
      )}

      <div className="row wrap" style={{ marginTop: 24 }}>
        <Link href="/dealers" className="btn ghost">
          View dealer list
        </Link>
        {r.sessionId ? (
          <Link href={`/session/${r.sessionId}`} className="btn primary">
            Continue → confirm &amp; negotiate →
          </Link>
        ) : (
          <Link href="/demo" className="btn primary">
            See the negotiation demo →
          </Link>
        )}
      </div>
    </>
  );
}

function Cell({ k, v }: { k: string; v: string }) {
  return (
    <div className="cell">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}

function AnchorView({ a }: { a: PricingAnchor }) {
  const min = a.market.low * 0.94;
  const max = a.market.high * 1.06;
  const ticks = [
    { label: "Fair", val: a.market.fair, fair: true },
    { label: "Target", val: a.target_otd, fair: false },
    { label: "Walk-away", val: a.walk_away, fair: false },
  ];
  return (
    <div className="card pad-lg" style={{ marginTop: 24 }}>
      <div className="card-title">Pricing Anchor · market band</div>
      <div className="row wrap" style={{ gap: 28, marginBottom: 4 }}>
        <MiniStat label="Fair value" value={usd(a.market.fair)} />
        <MiniStat label="Target OTD" value={usd(a.target_otd)} good />
        <MiniStat label="Red-flag (30%↓)" value={usd(a.red_flag_low)} />
        <span className="spacer" />
        <span className="small muted" style={{ alignSelf: "flex-end" }}>
          {a.source} · {a.as_of}
        </span>
      </div>
      <div className="anchor">
        {ticks.map((t) => (
          <div
            key={t.label}
            className={`tick${t.fair ? " fair" : ""}`}
            style={{ left: pct(t.val, min, max) + "%" }}
          >
            <span className="cap">{t.label}</span>
            <span className="val">{usd(t.val)}</span>
          </div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="small muted mono">low {usd(a.market.low)}</span>
        <span className="small muted mono">high {usd(a.market.high)}</span>
      </div>
    </div>
  );
}

function MiniStat({
  label,
  value,
  good,
}: {
  label: string;
  value: string;
  good?: boolean;
}) {
  return (
    <div>
      <div className="small muted">{label}</div>
      <div
        className="mono"
        style={{
          fontSize: "1.2rem",
          fontWeight: 700,
          color: good ? "#5fd05f" : "var(--ink)",
        }}
      >
        {value}
      </div>
    </div>
  );
}
