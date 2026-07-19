"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface Turn {
  role: "buyer" | "seller";
  text: string;
}

// 병렬 통화 진행 보드 한 줄 (클릭하면 대화 펼침)
interface ParState {
  key: string;
  label: string;
  state: "calling" | "done" | "error";
  lines: Turn[];
  seller?: string;
}

const PERSONAS = [
  { key: "firm", label: "Firm dealer" },
  { key: "lowball_hidden_fees", label: "Lowball (hidden fees)" },
  { key: "upseller", label: "Upseller" },
];

// 음소거/합성실패 시 텍스트를 읽을 만큼 머무는 시간(ms)
const pace = (text: string) => Math.min(6000, Math.max(1400, text.length * 55));

export function LiveCallPanel({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [persona, setPersona] = useState("firm");
  const [loading, setLoading] = useState(false); // SSE 통화 스트림 수신 중
  const [presenting, setPresenting] = useState(false); // 프레젠터가 공개+재생 중
  const [turns, setTurns] = useState<Turn[] | null>(null);
  const [meta, setMeta] = useState<{ sellerLabel: string; outcome: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playIdx, setPlayIdx] = useState<number | null>(null); // 지금 말하는(공개되는) 말풍선
  const [muted, setMuted] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [par, setPar] = useState<ParState[] | null>(null);

  const stopRef = useRef(false); // 모든 오디오/프레젠터 중단
  const mutedRef = useRef(false);
  const busyRef = useRef(false); // run/replay 재진입 가드
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const acRef = useRef<AbortController | null>(null);
  // 프레젠터: SSE로 도착한 턴을 버퍼에 쌓고, 음성 페이스로 하나씩 공개+재생
  const pendingRef = useRef<Turn[]>([]);
  const revealedRef = useRef(0);
  const streamDoneRef = useRef(false);
  const presenterRef = useRef<Promise<void>>(Promise.resolve());

  // 언마운트 정리: 오디오 정지 + 스트림 취소 (페이지 이동해도 소리/누수 없음)
  useEffect(() => {
    return () => {
      stopRef.current = true;
      streamDoneRef.current = true;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      acRef.current?.abort();
    };
  }, []);

  function sleep(ms: number): Promise<void> {
    return new Promise((res) => {
      let elapsed = 0;
      const step = 80;
      const id = setInterval(() => {
        elapsed += step;
        if (stopRef.current || elapsed >= ms) {
          clearInterval(id);
          res();
        }
      }, step);
    });
  }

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

  // 한 클립 재생 + 말풍선 하이라이트. ended/error/play거부/의도적 pause 모두 resolve
  // (pause()는 이벤트만으론 resolve를 안 걸어주므로 onpause 명시 — 안 그러면 체인이 멈춤)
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
        if (stopRef.current) done(); // 의도적 정지일 때만 (자연 종료는 'ended' 처리)
      };
      a.play().catch(done);
    });
  }

  // 프레젠터 루프: 버퍼의 턴을 음성 페이스로 하나씩 공개(setTurns) + 재생 → 텍스트·음성 싱크
  async function presentLoop() {
    setPresenting(true);
    try {
      for (;;) {
        if (stopRef.current) break;
        if (pendingRef.current.length === 0) {
          if (streamDoneRef.current) break;
          setPlayIdx(null);
          await sleep(80); // 다음 턴 도착 대기 (폴링 — 로스트 웨이크 없음)
          continue;
        }
        const turn = pendingRef.current.shift()!;
        const idx = revealedRef.current++;
        setPlayIdx(null); // 합성 중엔 하이라이트 해제 (이전 말풍선이 '말하는 중'으로 남지 않게)
        // 음성을 먼저 합성한 뒤, 재생이 시작되는 순간에 텍스트를 공개 → 텍스트·음성 싱크
        let url: string | null = null;
        if (!mutedRef.current) url = await ttsUrl(turn.role, turn.text);
        if (url && mutedRef.current) {
          // 합성 도중 음소거되면 이 클립은 재생하지 않음
          URL.revokeObjectURL(url);
          url = null;
        }
        if (stopRef.current) {
          if (url) URL.revokeObjectURL(url);
          break;
        }
        setTurns((prev) => [...(prev ?? []), turn]);
        if (url) {
          await playClip(idx, url); // playClip이 setPlayIdx(idx)
          URL.revokeObjectURL(url);
        } else {
          setPlayIdx(idx);
          await sleep(pace(turn.text)); // 음소거/합성실패 → 읽을 시간만큼
        }
      }
    } finally {
      if (!stopRef.current) setPlayIdx(null);
      setPresenting(false);
    }
  }

  // 진행 중인 프레젠터/오디오를 멈추고 정리될 때까지 대기
  async function teardown() {
    stopRef.current = true;
    streamDoneRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    await presenterRef.current.catch(() => {});
  }

  // 한 통화의 SSE 스트림을 소비 (turn/done/error 콜백). 스트림이 끝나면 반환.
  async function streamCall(
    personaKey: string,
    cbs: {
      onTurn: (role: "buyer" | "seller", text: string) => void;
      onDone: (d: { sellerLabel?: string; outcome?: string }) => void;
      onError: (msg: string) => void;
    },
    signal: AbortSignal
  ): Promise<void> {
    const r = await fetch(`/api/session/${sessionId}/call`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ persona: personaKey }),
      signal,
    });
    if (!r.ok || !r.body) {
      let msg = "Call failed";
      try {
        const d = await r.json();
        msg = d.error ?? msg;
      } catch {
        /* no json */
      }
      cbs.onError(msg);
      return;
    }
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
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
        if (o.type === "turn" && o.role && typeof o.text === "string") cbs.onTurn(o.role, o.text);
        else if (o.type === "done") cbs.onDone(o);
        else if (o.type === "error") cbs.onError(o.error ?? "Call failed");
      }
    }
  }

  // 단일 통화: 텍스트 스트리밍 + 프레젠터가 음성 페이스로 공개+재생 (싱크)
  async function run() {
    if (busyRef.current) return; // 동기 재진입 가드 (단일/병렬/replay 모두 커버)
    busyRef.current = true;
    await teardown(); // 이전 통화 프레젠터/오디오 정리 (중첩 방지)

    stopRef.current = false;
    pendingRef.current = [];
    revealedRef.current = 0;
    streamDoneRef.current = false;
    setPar(null); // 단일 통화 → 병렬 보드 정리
    setLoading(true);
    setError(null);
    setTurns([]);
    setMeta(null);
    setPlayIdx(null);

    presenterRef.current = presentLoop(); // SSE와 동시 실행

    const ac = new AbortController();
    acRef.current = ac;
    const timer = setTimeout(() => ac.abort(), 180_000);
    try {
      await streamCall(
        persona,
        {
          onTurn: (role, text) => pendingRef.current.push({ role, text }), // 프레젠터가 페이스대로 공개
          onDone: (d) => {
            setMeta({ sellerLabel: d.sellerLabel ?? "Dealer", outcome: d.outcome ?? "callback" });
            router.refresh(); // 로깅된 실제 견적 반영
          },
          onError: (msg) => setError(msg),
        },
        ac.signal
      );
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setError("The call took too long and was cut off. Please try again.");
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      streamDoneRef.current = true; // 프레젠터: 더 이상 들어올 턴 없음 → 버퍼 비면 종료
      clearTimeout(timer);
      acRef.current = null;
      busyRef.current = false; // 프레젠터는 presenting 상태가 계속 가드
      setLoading(false);
    }
  }

  // 3종 딜러에게 **병렬** 라이브 통화 (Promise.all). 통화 하나 = buyer+seller 2 WS라 3병렬 =
  // 6 WS 동시 → 티어 동시성 한계로 한 건이 드롭될 수 있어, 0턴으로 끝난 통화는 순차로 한 번
  // 재시도(동시성 여유). 병렬의 속도 + 3/3 안정. 병렬 중엔 딜러별 진행 보드를 보여준다.
  async function runAll() {
    if (busyRef.current) return;
    busyRef.current = true;
    await teardown();
    stopRef.current = false;
    streamDoneRef.current = true; // 프레젠터 미사용
    setError(null);
    setMeta(null);
    setPlayIdx(null);
    setTurns(null); // 병렬은 단일 전사 안 씀
    setPar(PERSONAS.map((p) => ({ key: p.key, label: p.label, state: "calling", lines: [] })));

    const patch = (i: number, fn: (s: ParState) => ParState) =>
      setPar((prev) => (prev ? prev.map((s, j) => (j === i ? fn(s) : s)) : prev));

    const ac = new AbortController();
    acRef.current = ac;
    const timer = setTimeout(() => ac.abort(), 340_000);
    const turnsOf = PERSONAS.map(() => 0);

    const oneCall = (i: number) => {
      const p = PERSONAS[i]!;
      turnsOf[i] = 0;
      patch(i, (s) => ({ ...s, state: "calling", lines: [] }));
      return streamCall(
        p.key,
        {
          onTurn: (role, text) => {
            turnsOf[i] = (turnsOf[i] ?? 0) + 1;
            patch(i, (s) => ({ ...s, lines: [...s.lines, { role, text }] }));
          },
          onDone: (d) => patch(i, (s) => ({ ...s, seller: d.sellerLabel })),
          onError: () => {},
        },
        ac.signal
      ).then(
        () => patch(i, (s) => ({ ...s, state: (turnsOf[i] ?? 0) > 0 ? "done" : "error" })),
        () => patch(i, (s) => ({ ...s, state: "error" }))
      );
    };

    try {
      // 1차: 3건 동시
      await Promise.all(PERSONAS.map((_, i) => oneCall(i)));
      router.refresh();
      // 드롭(0턴)된 통화만 순차 재시도 — 이제 동시성 여유
      for (let i = 0; i < PERSONAS.length; i++) {
        if (stopRef.current) break;
        if (turnsOf[i] === 0) {
          await oneCall(i);
          router.refresh();
        }
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      clearTimeout(timer);
      acRef.current = null;
      busyRef.current = false; // 보드는 결과(✓)로 유지 — parRunning=false라 버튼 재활성
    }
  }

  // 통화 후 다시 듣기: 모든 대사를 병렬 합성 후 순서대로 재생 (새 통화비용 없음)
  async function replay() {
    if (!turns || turns.length === 0 || busyRef.current || loading || presenting) return;
    busyRef.current = true;
    let urls: (string | null)[] = [];
    try {
      await teardown();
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
    streamDoneRef.current = true;
    acRef.current?.abort(); // 진행 중인 통화 스트림(단일/배치)도 중단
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
    mutedRef.current = m; // 다음 대사부터 반영 (현재 재생 중인 클립은 마저 끝냄)
  }

  const showTranscript = !par && turns && turns.length > 0;
  const parRunning = par ? par.some((s) => s.state === "calling") : false;
  const busy = loading || presenting || replaying || parRunning;
  const canReplay = !busy && showTranscript;

  return (
    <div className="card pad-lg" style={{ marginTop: 22 }}>
      <div className="card-title">Live call · ElevenLabs agent-to-agent</div>
      <p className="muted small" style={{ marginTop: -4, marginBottom: 14 }}>
        Call all 3 dealer styles <strong style={{ color: "var(--ink)" }}>in parallel</strong> for a
        ranked comparison, or run one at a time to watch (and hear) a single negotiation unfold
        line-by-line. Real agent-to-agent calls.
      </p>
      <div className="row wrap" style={{ alignItems: "center", gap: 8 }}>
        <button className="btn primary" onClick={runAll} disabled={busy}>
          {parRunning ? "Calling 3 dealers in parallel…" : "▶ Run all 3 dealers"}
        </button>
        <span className="muted small">or one:</span>
        <select
          value={persona}
          onChange={(e) => setPersona(e.target.value)}
          disabled={busy}
        >
          {PERSONAS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <button className="btn ghost" onClick={run} disabled={busy}>
          {loading || presenting ? "Negotiating…" : "Run one →"}
        </button>
        <button
          className="btn ghost sm"
          onClick={toggleMute}
          disabled={!loading && !presenting && !replaying}
          title={muted ? "Unmute voices" : "Mute voices"}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>

      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 12 }}>
          ✗ {error}
        </p>
      )}

      {(meta || busy || par) && (
        <div className="row wrap" style={{ marginTop: 14, gap: 8, alignItems: "center" }}>
          {par ? (
            <span className={`badge ${parRunning ? "warn" : "good"}`}>
              {parRunning ? "● 3 dealers · parallel" : "✓ 3 dealers called"}
            </span>
          ) : (
            <>
              {meta && <span className="badge neutral">{meta.sellerLabel}</span>}
              {meta && <span className="badge good">✓ live · {meta.outcome}</span>}
              {(loading || presenting) && <span className="badge warn">● live…</span>}
            </>
          )}
          <span className="spacer" />
          {busy ? (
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

      {par && (
        <div className="parboard">
          {par.map((s) => (
            <details key={s.key} className={`parrow ${s.state}`}>
              <summary>
                <span className="lbl">{s.seller ?? s.label}</span>
                <span className="st">
                  {s.state === "calling"
                    ? `negotiating… ${s.lines.length} turns`
                    : s.state === "done"
                      ? `✓ ${s.lines.length} turns · quote logged`
                      : "✗ no quote"}
                </span>
              </summary>
              {s.lines.length > 0 ? (
                <div className="chat" style={{ marginTop: 10 }}>
                  {s.lines.map((t, i) => (
                    <div key={i} className={`bubble ${t.role}`}>
                      <span className="who">
                        {t.role === "buyer" ? "Buyer AI" : s.seller ?? s.label}
                      </span>
                      <span className="txt">{t.text}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted small" style={{ marginTop: 8 }}>
                  Connecting…
                </p>
              )}
            </details>
          ))}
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
