import Link from "next/link";
import { Award, CalendarDays, Gamepad2, Globe2, Swords, Trophy, Wallet } from "lucide-react";
import type { MatchHistoryEntry, ProfileStats } from "@/lib/stats";

const ACHIEVEMENTS = [
  { key: "first", label: "First crown", icon: Trophy, test: (stats: ProfileStats) => stats.wins >= 1 },
  { key: "five", label: "Five-time winner", icon: Award, test: (stats: ProfileStats) => stats.wins >= 5 },
  { key: "veteran", label: "Table veteran", icon: Gamepad2, test: (stats: ProfileStats) => stats.gamesPlayed >= 10 },
  { key: "sharp", label: "Sharp closer", icon: Swords, test: (stats: ProfileStats) => stats.gamesPlayed >= 5 && stats.winRate >= 50 },
  { key: "wealth", label: "Skyline investor", icon: Wallet, test: (stats: ProfileStats) => stats.totalEarned >= 10_000 },
  { key: "world", label: "World Event Survivor", icon: Globe2, test: (stats: ProfileStats) => stats.worldEventsExperienced >= 10 },
  { key: "worlds", label: "Living World veteran", icon: Globe2, test: (stats: ProfileStats) => stats.worldEventsExperienced >= 40 },
];

export default function ProfileView({
  username,
  avatar,
  isGuest,
  createdAt,
  email,
  emailVerified,
  stats,
  history,
  isOwn,
  actions,
}: {
  username: string;
  avatar: string;
  isGuest: boolean;
  createdAt: string;
  email: string | null;
  emailVerified: boolean;
  stats: ProfileStats;
  history: MatchHistoryEntry[];
  isOwn: boolean;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      <header className="panel relative overflow-hidden p-5 sm:p-6">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-mint/8 via-transparent to-violet/10" aria-hidden="true" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="grid h-16 w-16 place-items-center rounded-2xl border border-line bg-ink text-3xl" aria-hidden="true">
            {avatar}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-black text-white">{username}</h1>
              {isGuest ? <span className="chip border-gold/30 text-gold">Guest</span> : <span className="chip border-mint/30 text-mint">Ranked</span>}
              {!isGuest && emailVerified ? <span className="chip">Email verified</span> : null}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> Joined {new Date(createdAt).toLocaleDateString()}</span>
              <span>Favourite mode: <span className="font-semibold text-slate-200 capitalize">{stats.favoriteMode ?? "—"}</span></span>
              {isOwn && email ? <span className="truncate">{email}</span> : null}
            </p>
          </div>
          {actions}
        </div>
        {isOwn && isGuest ? (
          <div className="mt-4 rounded-xl border border-gold/30 bg-gold/5 p-3 text-sm text-slate-200">
            You are playing as a guest. <Link href="/signup" className="font-semibold text-mint hover:underline">Upgrade to a registered account</Link>{" "}
            to keep these stats, appear on leaderboards and sign in from other devices.
          </div>
        ) : null}
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Games", value: stats.gamesPlayed },
          { label: "Wins", value: stats.wins, accent: "text-mint" },
          { label: "Win rate", value: `${stats.winRate}%` },
          { label: "Total earned", value: `$${stats.totalEarned.toLocaleString("en-US")}` },
          { label: "Best finish", value: stats.bestPlacement ? `#${stats.bestPlacement}` : "—" },
          { label: "Mode", value: stats.favoriteMode ? stats.favoriteMode.replace(/^./, (letter) => letter.toUpperCase()) : "—" },
          { label: "World events", value: stats.worldEventsExperienced, accent: "text-sky" },
        ].map((item) => (
          <div key={item.label} className="panel-soft px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{item.label}</p>
            <p className={`mt-0.5 text-lg font-extrabold ${item.accent ?? "text-white"}`}>{item.value}</p>
          </div>
        ))}
      </section>

      <section className="panel p-5">
        <h2 className="text-lg font-bold text-white">Achievements</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {ACHIEVEMENTS.map((achievement) => {
            const unlocked = achievement.test(stats);
            return (
              <span
                key={achievement.key}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  unlocked ? "border-mint/40 bg-mint/10 text-mint" : "border-line bg-ink/50 text-muted"
                }`}
                title={unlocked ? "Unlocked" : "Locked"}
              >
                <achievement.icon className="h-4 w-4" aria-hidden="true" />
                {achievement.label}
              </span>
            );
          })}
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="text-lg font-bold text-white">Match history</h2>
          <p className="text-xs text-muted">Server-recorded results from finished matches.</p>
        </div>
        {history.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-muted">
            No finished matches yet. {isOwn ? <Link href="/play" className="font-semibold text-mint hover:underline">Start your first table</Link> : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-[10px] uppercase tracking-[0.14em] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-2 font-bold">Finished</th>
                  <th scope="col" className="px-3 py-2 font-bold">Mode</th>
                  <th scope="col" className="px-3 py-2 text-right font-bold">Players</th>
                  <th scope="col" className="px-3 py-2 text-right font-bold">Finish</th>
                  <th scope="col" className="px-3 py-2 text-right font-bold">Cash</th>
                  <th scope="col" className="px-5 py-2 font-bold">Winner</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry) => (
                  <tr key={entry.gameId} className="border-t border-line/70">
                    <td className="px-5 py-2.5 text-muted">{entry.finishedAt ? new Date(entry.finishedAt).toLocaleDateString() : "—"}</td>
                    <td className="px-3 py-2.5 capitalize text-slate-200">{entry.mode}</td>
                    <td className="px-3 py-2.5 text-right text-muted">{entry.playerCount}</td>
                    <td className={`px-3 py-2.5 text-right font-bold ${entry.placement === 1 ? "text-gold" : "text-slate-200"}`}>
                      {entry.bankrupt ? "Bankrupt" : entry.placement ? `#${entry.placement}` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-mint">${entry.finalMoney.toLocaleString("en-US")}</td>
                    <td className="px-5 py-2.5 text-slate-200">{entry.winnerName ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
