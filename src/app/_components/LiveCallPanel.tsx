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
    // 라이브 통화는 ~75-90s. 배포 환경의 프록시가 연결을 끊어도 버튼이 무한 대기하지
    // 않도록 클라이언트 측에서 150s 안전 타임아웃을 건다.
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 150_000);
    try {
      const r = await fetch(`/api/session/${sessionId}/call`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ persona }),
        signal: ac.signal,
      });
      const d = await r.json();
      if (!r.ok) setError(d.error ?? "Call failed");
      else {
        setTurns(d.transcript ?? []);
        setMeta({ sellerLabel: d.sellerLabel, outcome: d.outcome });
        router.refresh(); // 세션에 로깅된 실제 견적 반영
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setError("The call took too long and was cut off. Please try again.");
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      clearTimeout(timer);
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
