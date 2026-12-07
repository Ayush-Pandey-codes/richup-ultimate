"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { KeyRound, Loader2, LogIn, UserRound } from "lucide-react";
import { api, ensureSession, type SessionUser } from "@/lib/client";
import { useAuth, useToast } from "@/components/providers";
import { TurnstileWidget } from "@/components/auth/turnstile";

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const toast = useToast();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState("/play");
  const [turnstileToken, setTurnstileToken] = useState<string>("");

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

  useEffect(() => {
    const target = new URLSearchParams(window.location.search).get("next");
    if (target && target.startsWith("/")) setNext(target);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api<{ user: SessionUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier, password, turnstileToken }),
      });
      setUser(data.user);
      toast(`Welcome back, ${data.user.username}.`, "success");
      router.push(next);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not sign in.", "error");
      setBusy(false);
      setTurnstileToken("");
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 py-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-mint">Welcome back</p>
        <h1 className="mt-1 text-3xl font-black text-white">Sign in to Richup</h1>
        <p className="mt-2 text-sm text-muted">Pick up your stats, leaderboard rank and running matches.</p>
      </div>

      <form onSubmit={submit} className="panel space-y-4 p-5">
        <div>
          <label htmlFor="identifier" className="label">Email or username</label>
          <input id="identifier" className="input" autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" className="input" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        {siteKey ? (
          <div className="pt-2">
            <TurnstileWidget siteKey={siteKey} onToken={setTurnstileToken} theme="auto" />
            <p className="mt-1 text-xs text-muted text-center">Protected by Cloudflare Turnstile</p>
          </div>
        ) : null}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
          Sign in
        </button>
        <div className="divider" />
        <button
          type="button"
          className="btn btn-secondary w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const user = await ensureSession();
              setUser(user);
              router.push(next);
            } catch (error) {
              toast(error instanceof Error ? error.message : "Could not start a guest session.", "error");
              setBusy(false);
            }
          }}
        >
          <UserRound className="h-4 w-4" /> Continue as guest
        </button>
        <p className="text-center text-xs text-muted">
          New here? <Link href="/signup" className="font-semibold text-mint hover:underline">Create an account</Link>
        </p>
      </form>

      <p className="flex items-center justify-center gap-2 text-xs text-muted">
        <KeyRound className="h-3.5 w-3.5" /> Passwords are hashed with scrypt. Sessions are HTTP-only cookies.
      </p>
    </div>
  );
}
