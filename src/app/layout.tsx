import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "The Negotiator",
  description: "중고차 딜러 협상 에이전트 — 대시보드",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
