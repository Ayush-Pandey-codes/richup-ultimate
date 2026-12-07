"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Copy, Loader2, ShieldCheck, UserPlus } from "lucide-react";
import { api, type SessionUser } from "@/lib/client";
import { useAuth, useToast } from "@/components/providers";
import { TurnstileWidget } from "@/components/auth/turnstile";

export default function SignupPage() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [verifyUrl, setVerifyUrl] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>("");

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

  useEffect(() => {
    if (user?.isGuest) setUsername(user.username);
  }, [user]);

  const upgrading = Boolean(user?.isGuest);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api<{ user: SessionUser; verifyUrl: string | null }>(
        upgrading ? "/api/auth/upgrade" : "/api/auth/register",
        { method: "POST", body: JSON.stringify({ email, username, password, turnstileToken }) },
      );
      setUser(data.user);
      setVerifyUrl(data.verifyUrl);
      toast(upgrading ? "Guest session upgraded — progress kept." : `Account created. Welcome, ${data.user.username}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not create the account.", "error");
    } finally {
      setBusy(false);
      setTurnstileToken("");
    }
  }

  if (verifyUrl) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 py-10">
        <div className="panel p-6">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-mint/30 bg-mint/10 text-mint">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-2xl font-black text-white">Account ready</h1>
          <p className="mt-2 text-sm text-muted">
            Email delivery is not configured in this environment, so your verification link is shown here. Open it
            once to mark the address as verified. You can play immediately either way.
          </p>
          <div className="mt-4 rounded-lg border border-line bg-ink p-3 text-xs">
            <p className="break-all font-mono text-slate-300">{verifyUrl}</p>
            <button
              type="button"
              className="btn btn-secondary mt-3 w-full"
              onClick={async () => {
                await navigator.clipboard.writeText(verifyUrl);
                toast("Verification link copied.", "success");
              }}
            >
              <Copy className="h-4 w-4" /> Copy verification link
            </button>
          </div>
          <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => router.push("/play")}>
            Continue to the lobby
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 py-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-mint">{upgrading ? "Keep your progress" : "Create account"}</p>
        <h1 className="mt-1 text-3xl font-black text-white">{upgrading ? "Upgrade your guest session" : "Join Richup Ultimate"}</h1>
        <p className="mt-2 text-sm text-muted">
          {upgrading
            ? "Your current guest stats, avatar and running games are linked to the new account."
            : "Registered accounts unlock ranked leaderboards, verified stats and persistent match history."}
        </p>
      </div>

      <form onSubmit={submit} className="panel space-y-4 p-5">
        <div>
          <label htmlFor="username" className="label">Username</label>
          <input id="username" className="input" autoComplete="nickname" required minLength={3} maxLength={20} value={username} onChange={(event) => setUsername(event.target.value)} />
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" className="input" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" className="input" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
          <p className="mt-1 text-xs text-muted">At least 8 characters. Stored as a salted scrypt hash.</p>
        </div>
        {siteKey ? (
          <div className="pt-2">
            <TurnstileWidget siteKey={siteKey} onToken={setTurnstileToken} theme="auto" />
            <p className="mt-1 text-xs text-muted text-center">Protected by Cloudflare Turnstile</p>
          </div>
        ) : null}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          {upgrading ? "Upgrade account" : "Create account"}
        </button>
        <p className="text-center text-xs text-muted">
          Already registered? <Link href="/login" className="font-semibold text-mint hover:underline">Sign in</Link>
        </p>
      </form>
    </div>
  );
}
