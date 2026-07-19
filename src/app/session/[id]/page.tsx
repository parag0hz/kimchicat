import Link from "next/link";
import { getSession } from "@/store";
import { runCampaign } from "@/seller";
import { NegotiationReport } from "../../_components/NegotiationReport";
import { ConfirmButton } from "../../_components/ConfirmButton";
import { LiveCallPanel } from "../../_components/LiveCallPanel";
import { LiveResults } from "../../_components/LiveResults";

export const dynamic = "force-dynamic";

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

const CERT_LABEL: Record<string, string> = {
  used: "Used",
  cpo: "Certified Pre-Owned",
  third_party_certified: "Third-party certified",
};
const cap = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default function SessionPage({ params }: { params: { id: string } }) {
  const s = getSession(params.id);

  if (!s) {
    return (
      <main className="section container">
        <Link href="/intake" className="back">
          ← Intake
        </Link>
        <h1 style={{ fontSize: "2rem", marginTop: 14 }}>Session not found</h1>
        <p className="lead" style={{ marginTop: 10 }}>
          This session may have expired (sessions are kept in memory). Start a new intake.
        </p>
        <Link href="/intake" className="btn primary" style={{ marginTop: 16 }}>
          New intake →
        </Link>
      </main>
    );
  }

  const v = s.spec.vehicle;
  const confirmed = s.status === "confirmed";
  const campaign = confirmed ? runCampaign(s.anchor, s.spec) : null;

  return (
    <main className="section container">
      <Link href="/intake" className="back">
        ← Intake
      </Link>
      <div className="row wrap" style={{ marginTop: 14, marginBottom: 4 }}>
        <div className="eyebrow">Step 2 · Confirm & session</div>
        <span className="spacer" />
        {confirmed ? (
          <span className="badge good">✓ Confirmed · reused verbatim on every call</span>
        ) : (
          <span className="badge warn">Draft · calls locked until confirmed</span>
        )}
      </div>
      <h1 style={{ fontSize: "2rem" }}>
        {v.year} {v.make} {v.model} {v.trim}
      </h1>
      <p className="lead" style={{ marginTop: 10 }}>
        The confirmed job_spec is reused verbatim on every dealer call.
      </p>

      <div className="speclist" style={{ marginTop: 20 }}>
        <Cell k="Max mileage" v={v.mileage_max ? v.mileage_max.toLocaleString() + " mi" : "-"} />
        <Cell k="Budget (max OTD)" v={s.spec.budget.max_otd ? usd(s.spec.budget.max_otd) : "-"} />
        <Cell
          k="Your target OTD"
          v={s.spec.budget.target_otd ? usd(s.spec.budget.target_otd) : "-"}
        />
        <Cell k="Condition" v={cap(v.condition_min ?? "good")} />
        <Cell k="Listing" v={CERT_LABEL[v.certification ?? "used"] ?? "Used"} />
        <Cell k="Payment" v={s.spec.payment === "cash" ? "Cash" : "Finance"} />
        <Cell
          k="Location"
          v={[s.spec.location.city, s.spec.location.state].filter(Boolean).join(", ") || "-"}
        />
        <Cell k="Fair value" v={usd(s.anchor.market.fair)} />
        {(v.fuel || v.doors || v.drivetrain) && (
          <Cell
            k="Specs"
            v={
              [
                v.fuel ? cap(v.fuel) : null,
                v.doors ? `${v.doors}-door` : null,
                v.drivetrain ? v.drivetrain.toUpperCase() : null,
              ]
                .filter(Boolean)
                .join(" · ") || "-"
            }
          />
        )}
      </div>

      {!confirmed || !campaign ? (
        <div className="card pad-lg" style={{ marginTop: 22 }}>
          <h3>Ready to negotiate?</h3>
          <p className="muted small" style={{ marginTop: 8, marginBottom: 16 }}>
            Confirming locks this spec — it&apos;s then reused verbatim on every dealer call.
            No dealer is called until you confirm.
          </p>
          <ConfirmButton id={s.id} />
        </div>
      ) : (
        <>
          <LiveCallPanel sessionId={s.id} />
          {s.quotes.length > 0 && (
            <>
              <LiveResults quotes={s.quotes} anchor={s.anchor} calls={s.calls} />
              <details className="evidence" style={{ marginTop: 26 }}>
                <summary>
                  Deterministic forecast — how our engine predicted all 4 sellers
                </summary>
                <p className="muted small" style={{ marginTop: 8 }}>
                  Computed offline from the market anchor by the <code>nextMove</code> engine +
                  seller presets — <strong style={{ color: "var(--ink)" }}>not a live call</strong>,
                  a reference to compare against the live quotes above.
                </p>
                <NegotiationReport anchor={s.anchor} rows={campaign.rows} />
              </details>
            </>
          )}
        </>
      )}
    </main>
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
