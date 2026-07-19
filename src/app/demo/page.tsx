import Link from "next/link";
import { computeAnchor, BENCHMARKS } from "@/core";
import { runCampaign } from "@/seller";
import { DEMO_SPEC } from "@/demo/canonical";
import { NegotiationReport } from "../_components/NegotiationReport";

export const dynamic = "force-static";

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

export default function DemoPage() {
  const anchor = computeAnchor(DEMO_SPEC, BENCHMARKS, { asOf: "2026-07-18" });
  const { rows } = runCampaign(anchor, DEMO_SPEC);

  return (
    <main className="section container">
      <Link href="/" className="back">
        ← Home
      </Link>
      <div className="row wrap" style={{ marginTop: 14, marginBottom: 4 }}>
        <div className="eyebrow">Steps 5·6 · Negotiate & Report</div>
        <span className="spacer" />
        <span className="badge neutral">Offline deterministic sim · no keys</span>
      </div>
      <h1 style={{ fontSize: "2rem" }}>Negotiation report</h1>
      <p className="lead" style={{ marginTop: 10 }}>
        For a 2019 Honda Civic EX, the buyer agent negotiated against market price with 3
        dealers and a private seller.
      </p>

      <div className="row wrap" style={{ gap: 28, marginTop: 22 }}>
        <MiniStat label="Fair value" value={usd(anchor.market.fair)} />
        <MiniStat label="Target OTD" value={usd(anchor.target_otd)} good />
        <MiniStat label="Red-flag (30%↓)" value={usd(anchor.red_flag_low)} />
      </div>

      <NegotiationReport anchor={anchor} rows={rows} />

      <div className="row wrap" style={{ marginTop: 24 }}>
        <Link href="/intake" className="btn primary">
          Try it with your own car →
        </Link>
      </div>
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
