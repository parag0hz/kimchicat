import Link from "next/link";

const STEPS = [
  { n: "01", t: "인테이크", d: "원하는 차·예산을 텍스트/음성으로", done: true },
  { n: "02", t: "컨펌", d: "job_spec 확인 후 통화 시작" },
  { n: "03", t: "콜 리스트", d: "지역 딜러 목록화 (Google)", done: true },
  { n: "04", t: "Caller", d: "딜러 3+곳 병렬 통화·견적" },
  { n: "05", t: "Closer", d: "시장가 레버리지 협상" },
  { n: "06", t: "리포트", d: "OTD 랭킹 + 추천 + 근거" },
];

export default function Home() {
  return (
    <main>
      {/* hero */}
      <section className="section container">
        <div style={{ maxWidth: 720 }}>
          <div className="eyebrow">중고차 구매 · 음성 협상 에이전트</div>
          <h1 style={{ marginTop: 14 }}>
            AI가 딜러에게 전화해서,
            <br />
            <span style={{ color: "var(--brand)" }}>가격을 깎아옵니다.</span>
          </h1>
          <p className="lead" style={{ marginTop: 18 }}>
            같은 차 스펙으로 여러 딜러의{" "}
            <strong style={{ color: "var(--ink)" }}>out-the-door 견적</strong>을 모으고,
            시장가(KBB)를 근거로 협상해 <strong style={{ color: "var(--ink)" }}>최적 딜</strong>을 추천합니다.
          </p>
          <div className="row wrap" style={{ marginTop: 26 }}>
            <Link href="/intake" className="btn primary">
              시작하기 →
            </Link>
            <Link href="/demo" className="btn ghost">
              협상 데모 보기
            </Link>
          </div>
        </div>

        {/* headline stats */}
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: 40 }}>
          <div className="stat">
            <div className="label">시장가 대비 정규화</div>
            <div className="value">OTD 총액</div>
            <div className="small muted">스티커 아닌 doc fee·강제옵션 포함 비교</div>
          </div>
          <div className="stat">
            <div className="label">협상 판단</div>
            <div className="value">결정론 룰</div>
            <div className="small muted">가짜 견적 없이 실제 레버리지만</div>
          </div>
          <div className="stat">
            <div className="label">최근 데모 절감</div>
            <div className="value good">$726</div>
            <div className="small muted">개인 판매자 $17,806 추천</div>
          </div>
        </div>
      </section>

      {/* flow */}
      <section className="section container">
        <div className="row" style={{ marginBottom: 16 }}>
          <h2>어떻게 동작하나요</h2>
          <span className="spacer" />
          <span className="badge good">✓ 3·5·6단계 코어 완료</span>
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
            <h3>OTD 정규화</h3>
            <p className="muted small" style={{ marginTop: 8 }}>
              딜러는 doc fee·질소타이어·페인트보호로 비교를 흐립니다. 모든 견적을 총액으로 정규화해
              사과 대 사과 비교를 만듭니다.
            </p>
          </div>
          <div className="card">
            <div className="card-title">Evidence-backed</div>
            <h3>시장가 레버리지</h3>
            <p className="muted small" style={{ marginTop: 8 }}>
              "감으로 깎아주세요"가 아니라 "KBB $17,400인데 OTD $19,200, $1,800 과다" 로 밀어붙입니다.
            </p>
          </div>
          <div className="card">
            <div className="card-title">정직성</div>
            <h3>Red-flag 탐지</h3>
            <p className="muted small" style={{ marginTop: 8 }}>
              시장가 30%↓는 사고/침수 경고, 과다 수수료는 플래그. 옵션을 숨기지 않고 정보로 제공합니다.
            </p>
          </div>
        </div>
      </section>

      <footer className="section container">
        <hr className="div" />
        <p className="muted small">
          HackNation 6th Global AI Hackathon · Challenge 1: The Negotiator (후원: ElevenLabs)
        </p>
      </footer>
    </main>
  );
}
