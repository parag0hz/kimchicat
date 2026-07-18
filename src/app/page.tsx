import Link from "next/link";

export default function Home() {
  return (
    <main className="container">
      <h1>The Negotiator</h1>
      <p className="sub">중고차 딜러 협상 에이전트 — 대시보드 (개발 중)</p>

      <ul className="card-list">
        <li>
          <Link href="/dealers">📞 콜 리스트 — San Diego 중고차 딜러</Link>
          <p className="sub" style={{ margin: "6px 0 0" }}>
            플로우 3단계: Google Places로 지역 딜러 목록화 (전화·위치·평점)
          </p>
        </li>
      </ul>
    </main>
  );
}
