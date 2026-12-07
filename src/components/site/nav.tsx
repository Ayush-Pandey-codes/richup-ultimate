"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronDown, LayoutDashboard, LogOut, Menu, Trophy, User, X } from "lucide-react";
import { Logo, SoundToggle } from "./ui";
import { useAuth } from "@/components/providers";

const LINKS = [
  { href: "/play", label: "Play" },
  { href: "/world", label: "Living World" },
  { href: "/leaderboard", label: "Leaderboards" },
  { href: "/store", label: "Store" },
  { href: "/how-to-play", label: "How to play" },
];

export default function SiteNav() {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-abyss/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="shrink-0" aria-label="Richup Ultimate home">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                pathname === link.href ? "bg-panel2 text-white" : "text-muted hover:bg-panel/70 hover:text-white"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <SoundToggle />
          {loading ? (
            <span className="hidden h-9 w-24 animate-pulse rounded-lg bg-panel sm:block" />
          ) : user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="flex h-9 items-center gap-2 rounded-lg border border-line bg-panel/70 pl-1.5 pr-2.5 text-sm font-semibold text-slate-100 hover:border-line"
              >
                <span className="grid h-6 w-6 place-items-center rounded-md bg-ink text-sm" aria-hidden="true">{user.avatar}</span>
                <span className="hidden max-w-24 truncate sm:block">{user.username}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted" />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                  <div role="menu" className="pop-in absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-panel shadow-2xl">
                    <div className="border-b border-line px-4 py-3">
                      <p className="truncate text-sm font-bold text-white">{user.username}</p>
                      <p className="text-xs text-muted">{user.isGuest ? "Guest session" : user.email ?? "Registered player"}</p>
                    </div>
                    <Link href="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-200 hover:bg-panel2">
                      <User className="h-4 w-4" /> My profile
                    </Link>
                    <Link href="/play" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-200 hover:bg-panel2">
                      <LayoutDashboard className="h-4 w-4" /> Game lobby
                    </Link>
                    <Link href="/leaderboard" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-200 hover:bg-panel2">
                      <Trophy className="h-4 w-4" /> Leaderboards
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await logout();
                      }}
                      className="flex w-full items-center gap-2 border-t border-line px-4 py-2.5 text-left text-sm text-rose-200 hover:bg-panel2"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href="/login" className="btn btn-ghost h-9 min-h-0 px-3 py-1.5">
                Log in
              </Link>
              <Link href="/signup" className="btn btn-primary h-9 min-h-0 px-3 py-1.5">
                Sign up
              </Link>
            </div>
          )}
          <button
            type="button"
            className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-panel/60 text-muted md:hidden"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-line bg-ink px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${pathname === link.href ? "bg-panel2 text-white" : "text-muted"}`}
              >
                {link.label}
              </Link>
            ))}
            {!user && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Link href="/login" className="btn btn-secondary" onClick={() => setMobileOpen(false)}>Log in</Link>
                <Link href="/signup" className="btn btn-primary" onClick={() => setMobileOpen(false)}>Sign up</Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
