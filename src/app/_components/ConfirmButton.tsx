"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ConfirmButton({ id }: { id: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!r.ok) {
        const d = await r.json();
        setError(d.error ?? "Confirm failed");
        setLoading(false);
        return;
      }
      router.refresh(); // 서버 컴포넌트 재렌더 → 리포트 노출
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    }
  }

  return (
    <>
      <button className="btn primary" disabled={loading} onClick={confirm}>
        {loading ? "Confirming…" : "Confirm & run negotiation →"}
      </button>
      {error && (
        <p className="small" style={{ color: "#e87a7a", marginTop: 10 }}>
          ✗ {error}
        </p>
      )}
    </>
  );
}
