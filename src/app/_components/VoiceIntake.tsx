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
  });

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

  // "Done" — 통화를 끝내고 대화 전사를 그대로 Claude 추출(/api/intake)로 보내
  // job_spec을 만든 뒤 세션 대시보드로 이동한다. 완료 시점은 사용자가 통제.
  async function finish() {
    if (savingRef.current) return;
    const spoken = lines;
    if (spoken.length === 0) {
      setError("Tell me about the car first, then tap Done.");
      return;
    }
    savingRef.current = true;
    setPhase("saving");
    setError(null);
    conversation.endSession();
    const transcript = spoken
      .map((l) => `${l.source === "user" ? "Customer" : "Agent"}: ${l.text}`)
      .join("\n");
    try {
      const r = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: transcript }),
      });
      const d = await r.json();
      if (r.ok && d.sessionId) {
        setPhase("done");
        router.push(`/session/${d.sessionId}`);
        return;
      }
      savingRef.current = false;
      setPhase("idle");
      const miss =
        Array.isArray(d.missing) && d.missing.length
          ? ` Still missing: ${d.missing.join(", ")}.`
          : "";
      setError(
        (d.error ?? "Couldn't build a spec from that.") +
          miss +
          " Tap Start talking to add detail."
      );
    } catch (e) {
      savingRef.current = false;
      setPhase("idle");
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function cancel() {
    conversation.endSession();
    savingRef.current = false;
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
            {phase === "idle" &&
              "Talk through what you want, then tap Done — we build your job_spec from the conversation."}
            {phase === "connecting" && "Connecting to the voice agent…"}
            {phase === "live" &&
              (speaking ? "Agent speaking…" : "Listening… tap Done when you're finished.")}
            {phase === "saving" && "Analyzing the conversation…"}
            {phase === "done" && "Got it — opening your dashboard…"}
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
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost" onClick={cancel} disabled={phase === "saving"}>
              Cancel
            </button>
            <button className="btn primary" onClick={finish} disabled={phase === "saving"}>
              {phase === "saving" ? "Analyzing…" : "✓ Done — analyze"}
            </button>
          </div>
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
