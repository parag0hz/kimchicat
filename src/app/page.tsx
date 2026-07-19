import Link from "next/link";

const STEPS = [
  { n: "01", t: "Intake", d: "Your car & budget, by text or voice", done: true },
  { n: "02", t: "Confirm", d: "Approve the job_spec before any call" },
  { n: "03", t: "Call list", d: "Local dealers via Google Places", done: true },
  { n: "04", t: "Caller", d: "Parallel calls to 3+ dealers" },
  { n: "05", t: "Closer", d: "Negotiate with market leverage" },
  { n: "06", t: "Report", d: "Ranked OTD + pick + evidence" },
];

export default function Home() {
  return (
    <main>
      {/* hero */}
      <section className="section container">
        <div style={{ maxWidth: 720 }}>
          <div className="eyebrow">Used-car buying · Voice negotiation agent</div>
          <h1 style={{ marginTop: 14 }}>
            AI calls the dealers
            <br />
            <span style={{ color: "var(--brand)" }}>and talks the price down.</span>
          </h1>
          <p className="lead" style={{ marginTop: 18 }}>
            It collects{" "}
            <strong style={{ color: "var(--ink)" }}>out-the-door quotes</strong> from
            several dealers for the same spec, negotiates against market price (KBB), and
            recommends the <strong style={{ color: "var(--ink)" }}>best deal</strong>.
          </p>
          <div className="row wrap" style={{ marginTop: 26 }}>
            <Link href="/intake" className="btn primary">
              Get started →
            </Link>
            <Link href="/demo" className="btn ghost">
              See the negotiation demo
            </Link>
          </div>
        </div>

        {/* headline stats */}
        <div
          className="grid"
          style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: 40 }}
        >
          <div className="stat">
            <div className="label">Market-normalized</div>
            <div className="value">OTD total</div>
            <div className="small muted">Compare full price, not the sticker</div>
          </div>
          <div className="stat">
            <div className="label">Negotiation logic</div>
            <div className="value">Deterministic</div>
            <div className="small muted">Real leverage only — no fabricated quotes</div>
          </div>
          <div className="stat">
            <div className="label">Latest demo savings</div>
            <div className="value good">$726</div>
            <div className="small muted">Private seller $17,806 recommended</div>
          </div>
        </div>
      </section>

      {/* flow */}
      <section className="section container">
        <div className="row" style={{ marginBottom: 16 }}>
          <h2>How it works</h2>
          <span className="spacer" />
          <span className="badge good">✓ Steps 3·5·6 core done</span>
        </div>
        <div className="flow">
          {STEPS.map((s) => (
            <div key={s.n} className={`step${s.done ? " done" : ""}`}>
              <div className="n">
                {s.n} {s.done ? "✓" : ""}
              </div>
              <div className="t">{s.t}</div>
              <div className="d">{s.d}</div>
            </div>
          ))}
        </div>
      </section>

      {/* differentiators */}
      <section className="section container">
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <div className="card">
            <div className="card-title">Killer feature</div>
            <h3>OTD normalization</h3>
            <p className="muted small" style={{ marginTop: 8 }}>
              Dealers blur comparison with doc fees, nitrogen tires, and paint protection.
              We normalize every quote to the out-the-door total for an apples-to-apples
              comparison.
            </p>
          </div>
          <div className="card">
            <div className="card-title">Evidence-backed</div>
            <h3>Market leverage</h3>
            <p className="muted small" style={{ marginTop: 8 }}>
              Not "please give me a discount," but "KBB is $17,400 and your OTD is $19,200
              — that's $1,800 over."
            </p>
          </div>
          <div className="card">
            <div className="card-title">Honesty</div>
            <h3>Red-flag detection</h3>
            <p className="muted small" style={{ marginTop: 8 }}>
              30%↓ below market flags accident/flood risk; excessive fees get flagged. We
              surface options as information — never hide them.
            </p>
          </div>
        </div>
      </section>

      <footer className="section container">
        <hr className="div" />
        <p className="muted small">
          HackNation 6th Global AI Hackathon · Challenge 1: The Negotiator (sponsored by
          ElevenLabs)
        </p>
      </footer>
    </main>
  );
}
