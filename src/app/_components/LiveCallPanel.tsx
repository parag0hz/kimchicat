"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Turn {
  role: "buyer" | "seller";
  text: string;
}

const PERSONAS = [
  { key: "firm", label: "Firm dealer" },
  { key: "lowball_hidden_fees", label: "Lowball (hidden fees)" },
  { key: "upseller", label: "Upseller" },
];

export function LiveCallPanel({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [persona, setPersona] = useState("firm");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<Turn[] | null>(null);
  const [meta, setMeta] = useState<{ sellerLabel: string; outcome: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    setTurns(null);
    setMeta(null);
    try {
      const r = await fetch(`/api/session/${sessionId}/call`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ persona }),
      });
      const d = await r.json();
      if (!r.ok) setError(d.error ?? "Call failed");
      else {
        setTurns(d.transcript ?? []);
        setMeta({ sellerLabel: d.sellerLabel, outcome: d.outcome });
        router.refresh(); // 세션에 로깅된 실제 견적 반영
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card pad-lg" style={{ marginTop: 22 }}>
      <div className="card-title">Live call · ElevenLabs agent-to-agent</div>
      <p className="muted small" style={{ marginTop: -4, marginBottom: 14 }}>
        Run a real buyer↔dealer voice call (text mode). The buyer agent negotiates with your
        market anchor and logs an itemized quote. Takes ~40-60s.
      </p>
      <div className="row wrap">
        <select value={persona} onChange={(e) => setPersona(e.target.value)} disabled={loading}>
          {PERSONAS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <button className="btn primary" onClick={run} disabled={loading}>
          {loading ? "Calling… (~1 min)" : "Run live call →"}
        </button>
      </div>

      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 12 }}>
          ✗ {error}
        </p>
      )}

      {meta && (
        <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
          <span className="badge neutral">{meta.sellerLabel}</span>
          <span className="badge good">✓ live · {meta.outcome}</span>
        </div>
      )}

      {turns && turns.length > 0 && (
        <div className="chat" style={{ marginTop: 14 }}>
          {turns.map((t, i) => (
            <div key={i} className={`bubble ${t.role}`}>
              <span className="who">{t.role === "buyer" ? "Buyer AI" : meta?.sellerLabel ?? "Dealer"}</span>
              <span className="txt">{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
