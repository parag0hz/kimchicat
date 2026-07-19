import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata = {
  title: "The Negotiator — 중고차 협상 에이전트",
  description:
    "AI가 여러 딜러에게 전화해 OTD 견적을 모으고, 시장가를 근거로 협상해 최적 딜을 추천합니다.",
};

function Nav() {
  return (
    <nav className="nav">
      <div className="inner">
        <Link href="/" className="brand">
          <span className="dot">🤝</span>
          <span>The Negotiator</span>
        </Link>
        <span className="spacer" />
        <Link href="/intake" className="link">
          인테이크
        </Link>
        <Link href="/dealers" className="link">
          딜러
        </Link>
        <Link href="/demo" className="link">
          협상 데모
        </Link>
      </div>
    </nav>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <Nav />
        {children}
      </body>
    </html>
  );
}
