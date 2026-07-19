"use client";

import { useState } from "react";
import Link from "next/link";
import type { JobSpec, PricingAnchor } from "@/core";

interface IntakeResult {
  spec: JobSpec;
  missing: string[];
  anchor: PricingAnchor | null;
  priceable: boolean;
  model?: string;
}

const EXAMPLE =
  "2019 Honda Civic EX, around 52,000 miles, clean title. Budget up to $18,000 out the door, paying cash. Looking in San Diego, CA.";

const usd = (n: number) => "$" + n.toLocaleString("en-US");
const pct = (v: number, min: number, max: number) =>
  Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));

export default function IntakePage() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<IntakeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const r = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await r.json();
      if (!r.ok) setError(data.error ?? "분석 실패");
      else setResult(data as IntakeResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="section container">
      <Link href="/" className="back">
        ← 홈
      </Link>
      <div className="eyebrow" style={{ marginTop: 14 }}>
        1단계 · 인테이크
      </div>
      <h1 style={{ fontSize: "2rem", marginTop: 8 }}>원하는 차를 알려주세요</h1>
      <p className="lead" style={{ marginTop: 10 }}>
        매물 글·기존 견적·자유 문장 아무거나 붙여넣으면, Claude가{" "}
        <strong style={{ color: "var(--ink)" }}>job_spec</strong>으로 정리합니다.
      </p>

      <div className="card pad-lg" style={{ marginTop: 24 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="card-title" style={{ margin: 0 }}>
            매물 / 요청 텍스트
          </span>
          <span className="spacer" />
          <button className="btn ghost sm" onClick={() => setText(EXAMPLE)}>
            예시 채우기
          </button>
        </div>
        <textarea
          rows={5}
          value={text}
          placeholder="예: 2019 Honda Civic EX, 52k miles, 예산 $18k OTD, 현금, San Diego..."
          onChange={(e) => setText(e.target.value)}
        />
        <div className="row" style={{ marginTop: 14 }}>
          <button
            className="btn primary"
            disabled={loading || !text.trim()}
            onClick={analyze}
          >
            {loading ? "분석 중…" : "분석하기"}
          </button>
          {result?.model && <span className="small muted">via {result.model}</span>}
        </div>
        {error && (
          <p className="small" style={{ color: "#e87a7a", marginTop: 12 }}>
            ✗ {error}
          </p>
        )}
      </div>

      {result && <ResultView r={result} />}
    </main>
  );
}

function ResultView({ r }: { r: IntakeResult }) {
  const s = r.spec;
  const v = s.vehicle;
  return (
    <>
      <div className="row" style={{ margin: "32px 0 14px" }}>
        <h2>정리된 job_spec</h2>
        <span className="spacer" />
        {r.missing.length === 0 ? (
          <span className="badge good">✓ 필수 필드 완비</span>
        ) : (
          <span className="badge warn">부족: {r.missing.join(", ")}</span>
        )}
      </div>

      <div className="speclist">
        <Cell k="차량" v={`${v.year || "?"} ${v.make} ${v.model} ${v.trim}`.trim()} />
        <Cell
          k="최대 마일리지"
          v={v.mileage_max ? v.mileage_max.toLocaleString() + " mi" : "-"}
        />
        <Cell k="예산 (max OTD)" v={s.budget.max_otd ? usd(s.budget.max_otd) : "-"} />
        <Cell k="목표 OTD" v={s.budget.target_otd ? usd(s.budget.target_otd) : "-"} />
        <Cell k="결제" v={s.payment === "cash" ? "현금" : "할부"} />
        <Cell
          k="지역"
          v={[s.location.city, s.location.state].filter(Boolean).join(", ") || "-"}
        />
        <Cell k="컨디션 / 타이틀" v={`${v.condition_min ?? "-"} / ${v.title ?? "-"}`} />
        <Cell k="확정 상태" v="미확정 (컨펌 필요)" />
      </div>

      {r.anchor ? (
        <AnchorView a={r.anchor} />
      ) : (
        <div className="card" style={{ marginTop: 20 }}>
          <span className="badge warn">시장가 벤치마크 없음</span>
          <p className="small muted" style={{ marginTop: 10 }}>
            이 차종은 데모 벤치마크(5종)에 없어 Pricing Anchor를 계산하지 못했습니다. 예시(2019 Honda
            Civic EX)로 시도해 보세요.
          </p>
        </div>
      )}

      <div className="row wrap" style={{ marginTop: 24 }}>
        <Link href="/dealers" className="btn ghost">
          딜러 목록 보기
        </Link>
        <Link href="/demo" className="btn primary">
          협상 데모 보기 →
        </Link>
      </div>
    </>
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

function AnchorView({ a }: { a: PricingAnchor }) {
  const min = a.market.low * 0.94;
  const max = a.market.high * 1.06;
  const ticks = [
    { label: "공정가", val: a.market.fair, fair: true },
    { label: "목표", val: a.target_otd, fair: false },
    { label: "walk-away", val: a.walk_away, fair: false },
  ];
  return (
    <div className="card pad-lg" style={{ marginTop: 24 }}>
      <div className="card-title">Pricing Anchor · 시장가 밴드</div>
      <div className="row wrap" style={{ gap: 28, marginBottom: 4 }}>
        <MiniStat label="공정가 (fair)" value={usd(a.market.fair)} />
        <MiniStat label="목표 OTD" value={usd(a.target_otd)} good />
        <MiniStat label="red-flag (30%↓)" value={usd(a.red_flag_low)} />
        <span className="spacer" />
        <span className="small muted" style={{ alignSelf: "flex-end" }}>
          {a.source} · {a.as_of}
        </span>
      </div>
      <div className="anchor">
        {ticks.map((t) => (
          <div
            key={t.label}
            className={`tick${t.fair ? " fair" : ""}`}
            style={{ left: pct(t.val, min, max) + "%" }}
          >
            <span className="cap">{t.label}</span>
            <span className="val">{usd(t.val)}</span>
          </div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="small muted mono">저 {usd(a.market.low)}</span>
        <span className="small muted mono">고 {usd(a.market.high)}</span>
      </div>
    </div>
  );
}

function MiniStat({
  label,
  value,
  good,
}: {
  label: string;
  value: string;
  good?: boolean;
}) {
  return (
    <div>
      <div className="small muted">{label}</div>
      <div
        className="mono"
        style={{
          fontSize: "1.2rem",
          fontWeight: 700,
          color: good ? "#5fd05f" : "var(--ink)",
        }}
      >
        {value}
      </div>
    </div>
  );
}
