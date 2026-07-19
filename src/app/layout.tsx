import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata = {
  title: "The Negotiator — Used-Car Negotiation Agent",
  description:
    "AI calls multiple dealers to collect out-the-door quotes, negotiates against market price, and recommends the best deal.",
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
          Intake
        </Link>
        <Link href="/dealers" className="link">
          Dealers
        </Link>
        <Link href="/demo" className="link">
          Demo
        </Link>
      </div>
    </nav>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        {children}
      </body>
    </html>
  );
}
