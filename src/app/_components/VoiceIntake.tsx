"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConversationProvider, useConversation } from "@elevenlabs/react";

type Phase = "idle" | "connecting" | "live" | "saving" | "done" | "error";

interface Line {
  source: "user" | "ai";
  text: string;
}

function VoiceIntakeInner() {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const endRef = useRef<() => void>(() => {});

  const conversation = useConversation({
    onMessage: ({ message, source }) =>
      setLines((l) => [...l, { source, text: message }]),
    onError: (m) => {
      setError(typeof m === "string" ? m : "Voice error");
      setPhase("error");
    },
    onStatusChange: ({ status }) => {
      if (status === "connected") setPhase((p) => (p === "saving" || p === "done" ? p : "live"));
      if (status === "disconnected") setPhase((p) => (p === "saving" || p === "done" ? p : "idle"));
    },
    clientTools: {
      // 음성 에이전트가 요구사항을 다 모으면 이걸 호출한다 → 세션 생성 후 대시보드로 이동
      submit_spec: async (params: Record<string, unknown>) => {
        if (savingRef.current) return "Already saving.";
        savingRef.current = true;
        setPhase("saving");
        try {
          const r = await fetch("/api/intake/voice", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ fields: params }),
          });
          const d = await r.json();
          if (!r.ok || !d.sessionId) {
            savingRef.current = false;
            setPhase("live");
            return (
              d.error ??
              "Not enough yet — I still need make, model, year, budget, and city and state."
            );
          }
          setPhase("done");
          endRef.current();
          router.push(`/session/${d.sessionId}`);
          return "Saved. Opening the negotiation dashboard now.";
        } catch {
          savingRef.current = false;
          setPhase("live");
          return "That didn't save — let's try once more.";
        }
      },
    },
  });
  endRef.current = conversation.endSession;

  async function start() {
    setError(null);
    setLines([]);
    savingRef.current = false;
    setPhase("connecting");
    try {
      // 마이크 권한 먼저 (에러를 명확히 노출)
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = await fetch("/api/voice", { method: "POST" });
      const d = await r.json();
      if (!r.ok || !d.signedUrl) throw new Error(d.error ?? "Could not start voice session");
      await conversation.startSession({ signedUrl: d.signedUrl });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.name === "NotAllowedError"
            ? "Microphone permission denied — allow mic access and try again."
            : e.message
          : String(e)
      );
      setPhase("error");
    }
  }

  function stop() {
    conversation.endSession();
    setPhase("idle");
  }

  const live = phase === "live" || phase === "saving";
  const speaking = conversation.isSpeaking;

  return (
    <div className="card pad-lg voice-intake">
      <div className="row wrap" style={{ alignItems: "center" }}>
        <div className={`mic-orb ${live ? (speaking ? "speaking" : "listening") : ""}`}>
          <span>🎙️</span>
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="card-title" style={{ marginBottom: 4 }}>
            Voice intake · ElevenLabs
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            {phase === "idle" && "Talk through what you want — the AI builds your job_spec."}
            {phase === "connecting" && "Connecting to the voice agent…"}
            {phase === "live" && (speaking ? "Agent speaking…" : "Listening…")}
            {phase === "saving" && "Saving your requirements…"}
            {phase === "done" && "Saved — opening your dashboard…"}
            {phase === "error" && "Something went wrong."}
          </p>
        </div>
        <span className="spacer" />
        {!live ? (
          <button
            className="btn primary"
            onClick={start}
            disabled={phase === "connecting" || phase === "done"}
          >
            {phase === "connecting" ? "Connecting…" : "🎙️ Start talking"}
          </button>
        ) : (
          <button className="btn ghost" onClick={stop}>
            Stop
          </button>
        )}
      </div>

      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 12 }}>
          ✗ {error}
        </p>
      )}

      {lines.length > 0 && (
        <div className="chat" style={{ marginTop: 16 }}>
          {lines.map((l, i) => (
            <div key={i} className={`bubble ${l.source === "user" ? "buyer" : "seller"}`}>
              <span className="who">{l.source === "user" ? "You" : "Intake AI"}</span>
              <span className="txt">{l.text}</span>
            </div>
          ))}
        </div>
      )}

      <p className="small muted" style={{ marginTop: 14 }}>
        You&apos;re speaking with an AI (disclosed on the call). It only gathers your
        requirements — it never quotes or promises a dealer price.
      </p>
    </div>
  );
}

/** ConversationProvider로 감싼 음성 인테이크 진입점 */
export function VoiceIntake() {
  return (
    <ConversationProvider>
      <VoiceIntakeInner />
    </ConversationProvider>
  );
}
