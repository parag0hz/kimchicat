"use client";

import { useEffect, useRef, useState } from "react";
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
  const [loading, setLoading] = useState(false); // 스트리밍 통화 진행 중
  const [turns, setTurns] = useState<Turn[] | null>(null);
  const [meta, setMeta] = useState<{ sellerLabel: string; outcome: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playIdx, setPlayIdx] = useState<number | null>(null); // 지금 말하는 말풍선
  const [muted, setMuted] = useState(false);
  const [replaying, setReplaying] = useState(false);

  const stopRef = useRef(false); // 모든 오디오 중단 신호
  const mutedRef = useRef(false);
  const busyRef = useRef(false); // replay 재진입 가드
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const voiceChainRef = useRef<Promise<void>>(Promise.resolve()); // 라이브 음성 직렬 큐
  const acRef = useRef<AbortController | null>(null);

  // 언마운트 시: 오디오/스트림 정리 (페이지 이동해도 소리 안 남고 누수 방지)
  useEffect(() => {
    return () => {
      stopRef.current = true;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      acRef.current?.abort();
    };
  }, []);

  // 한 대사를 역할별 보이스 mp3 blob URL로 합성
  async function ttsUrl(role: "buyer" | "seller", text: string): Promise<string | null> {
    try {
      const r = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, role }),
      });
      if (!r.ok) return null;
      return URL.createObjectURL(await r.blob());
    } catch {
      return null;
    }
  }

  // 한 클립 재생 + 말풍선 하이라이트. ended/error/play거부/의도적 pause 모두에서 resolve
  // (pause()는 이벤트만으로는 resolve를 안 걸어주므로 onpause를 명시 — 안 그러면 체인이 멈춤)
  function playClip(index: number, url: string): Promise<void> {
    return new Promise((resolve) => {
      if (stopRef.current) return resolve();
      setPlayIdx(index);
      const a = new Audio(url);
      audioRef.current = a;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      a.onended = done;
      a.onerror = done;
      a.onpause = () => {
        if (stopRef.current) done(); // 의도적 정지일 때만 (자연 종료는 'ended'가 처리)
      };
      a.play().catch(done);
    });
  }

  // 진행 중인 라이브/재생 오디오를 멈추고 큐가 정리될 때까지 대기 (playClip pause-resolve에 의존)
  async function teardownAudio() {
    stopRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    await voiceChainRef.current.catch(() => {});
  }

  // 라이브: 도착한 턴의 음성을 직렬 큐에 넣어 순서대로 재생
  function speak(index: number, role: "buyer" | "seller", text: string) {
    voiceChainRef.current = voiceChainRef.current.then(async () => {
      if (stopRef.current || mutedRef.current) return;
      const url = await ttsUrl(role, text);
      if (!url) return;
      if (stopRef.current || mutedRef.current) {
        URL.revokeObjectURL(url);
        return;
      }
      await playClip(index, url);
      URL.revokeObjectURL(url);
    });
  }

  async function run() {
    if (loading || busyRef.current) return;
    // 이전 통화의 음성 체인이 남아있으면 먼저 끊고 초기화 (오디오 중첩 방지)
    await teardownAudio();
    stopRef.current = false;
    voiceChainRef.current = Promise.resolve();

    setLoading(true);
    setError(null);
    setTurns([]);
    setMeta(null);
    setPlayIdx(null);

    const ac = new AbortController();
    acRef.current = ac;
    const timer = setTimeout(() => ac.abort(), 180_000);
    try {
      const r = await fetch(`/api/session/${sessionId}/call`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ persona }),
        signal: ac.signal,
      });
      if (!r.ok || !r.body) {
        let msg = "Call failed";
        try {
          const d = await r.json();
          msg = d.error ?? msg;
        } catch {
          /* stream had no json */
        }
        setError(msg);
        return;
      }

      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let count = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n\n")) >= 0) {
          const evt = buf.slice(0, nl);
          buf = buf.slice(nl + 2);
          const dataLine = evt.split("\n").find((l) => l.startsWith("data:"));
          if (!dataLine) continue;
          let o: {
            type?: string;
            role?: "buyer" | "seller";
            text?: string;
            sellerLabel?: string;
            outcome?: string;
            error?: string;
          };
          try {
            o = JSON.parse(dataLine.slice(5).trim());
          } catch {
            continue;
          }
          if (o.type === "turn" && o.role && typeof o.text === "string") {
            const idx = count++;
            const role = o.role;
            const text = o.text;
            setTurns((prev) => [...(prev ?? []), { role, text }]);
            speak(idx, role, text);
          } else if (o.type === "done") {
            setMeta({ sellerLabel: o.sellerLabel ?? "Dealer", outcome: o.outcome ?? "callback" });
            router.refresh(); // 로깅된 실제 견적 반영
            voiceChainRef.current = voiceChainRef.current.then(() => {
              if (!stopRef.current) setPlayIdx(null); // 남은 음성 다 끝나면 하이라이트 해제
            });
          } else if (o.type === "error") {
            setError(o.error ?? "Call failed");
          }
        }
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setError("The call took too long and was cut off. Please try again.");
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      clearTimeout(timer);
      acRef.current = null;
      setLoading(false);
    }
  }

  // 통화 후 다시 듣기: 모든 대사를 병렬 합성 후 순서대로 재생 (새 통화비용 없음)
  async function replay() {
    if (!turns || turns.length === 0 || busyRef.current || loading) return;
    busyRef.current = true;
    let urls: (string | null)[] = [];
    try {
      await teardownAudio(); // 진행 중인 라이브 음성 정리
      stopRef.current = false;
      setReplaying(true);
      urls = await Promise.all(turns.map((t) => ttsUrl(t.role, t.text)));
      for (let i = 0; i < turns.length; i++) {
        if (stopRef.current) break;
        const url = urls[i];
        if (!url) continue;
        await playClip(i, url);
      }
      if (!stopRef.current) setPlayIdx(null);
    } finally {
      urls.forEach((u) => u && URL.revokeObjectURL(u));
      setReplaying(false);
      busyRef.current = false;
    }
  }

  function stopAudio() {
    stopRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayIdx(null);
    setReplaying(false);
  }

  function toggleMute() {
    const m = !muted;
    setMuted(m);
    mutedRef.current = m; // 다음 대사부터 무음 (현재 재생 중인 클립은 마저 끝냄)
  }

  const showTranscript = turns && turns.length > 0;
  const canReplay = !loading && !replaying && showTranscript;

  return (
    <div className="card pad-lg" style={{ marginTop: 22 }}>
      <div className="card-title">Live call · ElevenLabs agent-to-agent</div>
      <p className="muted small" style={{ marginTop: -4, marginBottom: 14 }}>
        Watch a real buyer↔dealer negotiation unfold live — each line appears and is spoken in
        a distinct voice (buyer vs dealer) as the two agents talk. Takes ~40-60s.
      </p>
      <div className="row wrap" style={{ alignItems: "center" }}>
        <select
          value={persona}
          onChange={(e) => setPersona(e.target.value)}
          disabled={loading || replaying}
        >
          {PERSONAS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <button className="btn primary" onClick={run} disabled={loading || replaying}>
          {loading ? "Negotiating live…" : "Run live call →"}
        </button>
        <button
          className="btn ghost sm"
          onClick={toggleMute}
          disabled={!loading && !replaying}
          title={muted ? "Unmute voices" : "Mute voices"}
        >
          {muted ? "🔇 Muted" : "🔊 Voice on"}
        </button>
      </div>

      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 12 }}>
          ✗ {error}
        </p>
      )}

      {(meta || loading) && (
        <div className="row wrap" style={{ marginTop: 14, gap: 8, alignItems: "center" }}>
          {meta && <span className="badge neutral">{meta.sellerLabel}</span>}
          {meta && <span className="badge good">✓ live · {meta.outcome}</span>}
          {loading && <span className="badge warn">● streaming…</span>}
          <span className="spacer" />
          {replaying ? (
            <button className="btn ghost sm" onClick={stopAudio}>
              ⏹ Stop
            </button>
          ) : (
            canReplay && (
              <button className="btn primary sm" onClick={replay}>
                ▶ Replay with voices
              </button>
            )
          )}
        </div>
      )}

      {showTranscript && (
        <div className="chat" style={{ marginTop: 14 }}>
          {turns!.map((t, i) => (
            <div
              key={i}
              ref={(el) => {
                if (el && i === playIdx) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
              }}
              className={`bubble ${t.role}${i === playIdx ? " active" : ""}`}
            >
              <span className="who">
                {t.role === "buyer" ? "Buyer AI" : meta?.sellerLabel ?? "Dealer"}
                {i === playIdx && (
                  <span className="speaking-dot" aria-hidden>
                    {" "}
                    ●
                  </span>
                )}
              </span>
              <span className="txt">{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
