import Link from "next/link";
import {
  Award,
  Bot,
  Dice5,
  Gavel,
  Globe2,
  Handshake,
  Layers,
  ShieldCheck,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
} from "lucide-react";
import BoardPreview from "@/components/site/board-preview";
import { CreateRoomButton, JoinCodeForm, PlayNowButton } from "@/components/site/cta";
import { getLeaderboard } from "@/lib/stats";

export const dynamic = "force-dynamic";

const FEATURES = [
  { icon: Globe2, title: "Living World events", body: "Forecast global events every five laps: booms, disasters, technology shifts and permanent eras that reshape rents." },
  { icon: Layers, title: "True server authority", body: "Validated turns, live dice, instant rent transfers and reconnection built in." },
  { icon: Layers, title: "Full property engine", body: "Colour groups, even building, mortgages, railroads, utilities and bank inventory limits." },
  { icon: Gavel, title: "Auctions that matter", body: "Decline a purchase and the table fights for it. Server timers, no sniping race conditions." },
  { icon: Handshake, title: "Real trades", body: "Offer cash and deeds, accept only valid assets. Every transfer is atomic and validated." },
  { icon: Bot, title: "Three AI difficulty tiers", body: "Bots buy, build, mortgage, bid and negotiate through the same validated action interface." },
  { icon: Trophy, title: "Season leaderboards", body: "Weekly, monthly and all-time rankings computed from validated finished matches." },
];

const MODES = [
  { name: "Classic", icon: Dice5, body: "$1,500 start · $200 salary · 120s turns", accent: "text-mint", mode: "classic" },
  { name: "Quick game", icon: Timer, body: "$1,000 start · faster clocks · perfect for a break", accent: "text-sky", mode: "quick" },
  { name: "Long game", icon: Swords, body: "$2,500 start · bigger economy · marathon table", accent: "text-violet", mode: "long" },
  { name: "Expanded", icon: Sparkles, body: "$2,000 start · investments · world events", accent: "text-gold", mode: "expanded" },
  { name: "World Chaos", icon: Globe2, body: "World event every 3 laps · investments · 90s turns", accent: "text-coral", mode: "world-chaos" },
];

export default async function LandingPage() {
  let leaders: Awaited<ReturnType<typeof getLeaderboard>> = [];
  try {
    leaders = await getLeaderboard("all", "wins");
  } catch {
    leaders = [];
  }

  return (
    <div className="flex flex-col gap-20 pb-10">
      <section className="relative pt-4">
        <div className="hero-grid pointer-events-none absolute inset-0 -z-10 opacity-40" aria-hidden="true" />
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <span className="chip border-mint/30 bg-mint/10 text-mint">
                <Sparkles className="h-3 w-3" /> Season 1 live
              </span>
              <span className="chip">
                <Users className="h-3 w-3" /> 2–8 players
              </span>
              <span className="chip">
                <ShieldCheck className="h-3 w-3" /> Server-authoritative
              </span>
            </div>
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
              Own the board.
              <br />
              <span className="gradient-text">Outplay the room.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Richup Ultimate is a fast online property trading game. Roll in, buy the skyline, build hotels,
              negotiate the trade of the match, and stare down your rivals in a live auction.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <PlayNowButton className="btn btn-primary px-6 text-base" label="Play now — it's free" />
              <Link href="/how-to-play" className="btn btn-secondary px-5">
                How to play
              </Link>
            </div>
            <div className="mt-5 max-w-md">
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-muted">Have a room code?</p>
              <JoinCodeForm compact />
            </div>
            <dl className="mt-7 grid max-w-lg grid-cols-3 gap-3">
              {[
                { label: "Board spaces", value: "40" },
                { label: "Dice fairness", value: "CSPRNG" },
                { label: "Guest ready", value: "No signup" },
              ].map((item) => (
                <div key={item.label} className="panel-soft px-3 py-2.5">
                  <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{item.label}</dt>
                  <dd className="text-base font-extrabold text-white">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <BoardPreview />
        </div>
      </section>

      <section aria-labelledby="features-heading">
        <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-mint">Built for real matches</p>
            <h2 id="features-heading" className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
              Everything the table needs, nothing it doesn&apos;t
            </h2>
          </div>
          <p className="max-w-sm text-sm text-muted">
            The engine validates every action. No client can invent dice, cash, deeds or an auction winner.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="panel group p-5 transition hover:border-mint/30">
              <span className="mb-3 grid h-10 w-10 place-items-center rounded-xl border border-line bg-ink text-mint transition group-hover:border-mint/40">
                <feature.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-base font-bold text-white">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{feature.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="modes-heading" className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky">Pick your pace</p>
          <h2 id="modes-heading" className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
            Three house rule sets. One clean engine.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Every mode uses the same deterministic rulebook with different economy, clocks and world-event cadence.
            Hosts can fine-tune starting cash, salary, auctions, rent multiplier, jail rules and the Living World inside
            a private room.
          </p>
          <Link href="/world" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-sky hover:underline">
            Explore every world event →
          </Link>
          <div className="mt-5 flex flex-wrap gap-2">
            <CreateRoomButton className="btn btn-secondary" label="Create a private room" />
            <PlayNowButton className="btn btn-ghost" label="Quick play" />
          </div>
        </div>
        <div className="grid gap-3">
          {MODES.map((mode) => (
            <article key={mode.name} className="panel flex items-start gap-4 p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-ink">
                <mode.icon className={`h-5 w-5 ${mode.accent}`} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-white">{mode.name}</h3>
                <p className="text-sm text-muted">{mode.body}</p>
              </div>
              <CreateRoomButton className="btn btn-secondary h-9 min-h-0 px-3 py-1.5 text-xs" mode={mode.mode} label="Host" />
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="leaders-heading" className="panel overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="leaders-heading" className="flex items-center gap-2 text-lg font-bold text-white">
              <Award className="h-5 w-5 text-gold" aria-hidden="true" /> Top of the table
            </h2>
            <p className="text-sm text-muted">All-time wins across registered players.</p>
          </div>
          <Link href="/leaderboard" className="text-sm font-semibold text-mint hover:underline">
            Full leaderboard →
          </Link>
        </div>
        {leaders.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-muted">No finished ranked matches yet. The first crown is unclaimed.</p>
            <div className="mt-4 flex justify-center">
              <PlayNowButton className="btn btn-primary" label="Claim the first win" />
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[10px] uppercase tracking-[0.16em] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-2 font-bold">#</th>
                  <th scope="col" className="px-3 py-2 font-bold">Player</th>
                  <th scope="col" className="px-3 py-2 text-right font-bold">Wins</th>
                  <th scope="col" className="px-3 py-2 text-right font-bold">Games</th>
                  <th scope="col" className="px-5 py-2 text-right font-bold">Rating</th>
                </tr>
              </thead>
              <tbody>
                {leaders.slice(0, 5).map((entry, index) => (
                  <tr key={entry.id} className="border-t border-line/70">
                    <td className="px-5 py-3 font-mono text-xs text-muted">{index + 1}</td>
                    <td className="px-3 py-3">
                      <Link href={`/profile/${entry.username}`} className="flex items-center gap-2 font-semibold text-white hover:text-mint">
                        <span className="grid h-7 w-7 place-items-center rounded-md bg-ink text-sm">{entry.avatar}</span>
                        {entry.username}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-mint">{entry.wins}</td>
                    <td className="px-3 py-3 text-right text-muted">{entry.gamesPlayed}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-gold">{entry.rating}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel relative overflow-hidden px-6 py-10 text-center sm:px-10">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-mint/10 via-transparent to-violet/15" aria-hidden="true" />
        <h2 className="text-2xl font-black text-white sm:text-3xl">The table is set. Take a seat.</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300 sm:text-base">
          Play instantly as a guest, upgrade later without losing your stats. Create a room code and invite friends,
          or jump into public matchmaking.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <PlayNowButton className="btn btn-primary px-6" label="Play now" />
          <CreateRoomButton className="btn btn-secondary px-6" label="Create a room" />
          <Link href="/signup" className="btn btn-ghost px-6">Create an account</Link>
        </div>
      </section>
    </div>
  );
}
