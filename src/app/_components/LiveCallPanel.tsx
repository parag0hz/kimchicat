"use client";

import { useRef, useState } from "react";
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

  // 협상 재생 (역할별 다른 목소리 TTS)
  const [playing, setPlaying] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [playIdx, setPlayIdx] = useState<number | null>(null);
  const stopRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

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

  // 각 대사를 역할별 보이스로 합성해 순서대로 재생하며 말풍선을 하이라이트한다.
  async function playVoices() {
    if (!turns || turns.length === 0 || playing) return;
    setPlaying(true);
    setPreparing(true);
    stopRef.current = false;

    // 부드러운 재생을 위해 모든 대사 오디오를 병렬로 미리 합성
    let urls: (string | null)[] = [];
    try {
      urls = await Promise.all(
        turns.map(async (t) => {
          try {
            const r = await fetch("/api/tts", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ text: t.text, role: t.role }),
            });
            if (!r.ok) return null;
            return URL.createObjectURL(await r.blob());
          } catch {
            return null;
          }
        })
      );
    } catch {
      /* 개별 실패는 null로 스킵 */
    }
    setPreparing(false);

    for (let i = 0; i < turns.length; i++) {
      if (stopRef.current) break;
      setPlayIdx(i);
      const url = urls[i];
      if (!url) continue;
      await new Promise<void>((resolve) => {
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.play().catch(() => resolve());
      });
    }

    urls.forEach((u) => u && URL.revokeObjectURL(u));
    audioRef.current = null;
    setPlayIdx(null);
    setPlaying(false);
  }

  function stopVoices() {
    stopRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayIdx(null);
    setPlaying(false);
    setPreparing(false);
  }

  return (
    <div className="card pad-lg" style={{ marginTop: 22 }}>
      <div className="card-title">Live call · ElevenLabs agent-to-agent</div>
      <p className="muted small" style={{ marginTop: -4, marginBottom: 14 }}>
        Run a real buyer↔dealer agent-to-agent negotiation. The buyer agent negotiates with
        your market anchor and logs an itemized quote (~40-60s). Then tap{" "}
        <strong style={{ color: "var(--ink)" }}>▶ Play with voices</strong> to hear it back —
        each agent in a distinct voice.
      </p>
      <div className="row wrap">
        <select
          value={persona}
          onChange={(e) => setPersona(e.target.value)}
          disabled={loading || playing}
        >
          {PERSONAS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <button className="btn primary" onClick={run} disabled={loading || playing}>
          {loading ? "Calling… (~1 min)" : "Run live call →"}
        </button>
      </div>

      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 12 }}>
          ✗ {error}
        </p>
      )}

      {meta && (
        <div className="row wrap" style={{ marginTop: 14, gap: 8, alignItems: "center" }}>
          <span className="badge neutral">{meta.sellerLabel}</span>
          <span className="badge good">✓ live · {meta.outcome}</span>
          <span className="spacer" />
          {turns && turns.length > 0 && (
            <button
              className={`btn sm ${playing ? "ghost" : "primary"}`}
              onClick={playing ? stopVoices : playVoices}
              disabled={loading}
            >
              {preparing
                ? "Preparing voices…"
                : playing
                  ? "⏹ Stop"
                  : "▶ Play with voices"}
            </button>
          )}
        </div>
      )}

      {turns && turns.length > 0 && (
        <div className="chat" style={{ marginTop: 14 }}>
          {turns.map((t, i) => (
            <div
              key={i}
              ref={(el) => {
                if (el && i === playIdx) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
              }}
              className={`bubble ${t.role}${i === playIdx ? " active" : ""}`}
            >
              <span className="who">
                {t.role === "buyer" ? "Buyer AI" : meta?.sellerLabel ?? "Dealer"}
                {i === playIdx && <span className="speaking-dot" aria-hidden> ●</span>}
              </span>
              <span className="txt">{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
