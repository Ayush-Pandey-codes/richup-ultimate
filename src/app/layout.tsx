import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { Providers } from "@/components/providers";
import SiteNav from "@/components/site/nav";
import { Logo } from "@/components/site/ui";

export const metadata: Metadata = {
  title: "Richup Ultimate — online property trading board game",
  description:
    "Own the board, outplay the room. A fast, modern multiplayer property trading game with auctions, trading, AI rivals and live leaderboards.",
  applicationName: "Richup Ultimate",
};

export const viewport: Viewport = {
  themeColor: "#060b15",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script
          async
          src="https://challenges.cloudflare.com/turnstile/v0/api.js"
          defer
        />
      </head>
      <body className="antialiased">
        <Providers>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-mint focus:px-3 focus:py-2 focus:text-sm focus:font-bold focus:text-black">
            Skip to content
          </a>
          <SiteNav />
          <main id="main" className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6">
            {children}
          </main>
          <footer className="border-t border-line/70 bg-ink/60">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-7 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-3">
                <Logo compact />
                <span>Richup Ultimate — an original property trading game.</span>
              </div>
              <nav className="flex flex-wrap gap-4" aria-label="Footer navigation">
                <Link href="/how-to-play" className="hover:text-white">Rules</Link>
                <Link href="/leaderboard" className="hover:text-white">Leaderboards</Link>
                <Link href="/play" className="hover:text-white">Play</Link>
                <span className="text-muted/60">© {new Date().getFullYear()}</span>
              </nav>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
