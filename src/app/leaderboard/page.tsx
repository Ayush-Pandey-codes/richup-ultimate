import Link from "next/link";
import { Crown, Medal, Target, Trophy } from "lucide-react";
import { getLeaderboard, type LeaderboardPeriod, type LeaderboardSort } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboards — Richup Ultimate" };

const PERIODS: { key: LeaderboardPeriod; label: string }[] = [
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "all", label: "All time" },
];

const SORTS: { key: LeaderboardSort; label: string }[] = [
  { key: "wins", label: "Wins" },
  { key: "rating", label: "Rating" },
  { key: "earned", label: "Total earned" },
];

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; sort?: string }>;
}) {
  const params = await searchParams;
  const period: LeaderboardPeriod = params.period === "week" || params.period === "month" ? params.period : "all";
  const sort: LeaderboardSort = params.sort === "rating" || params.sort === "earned" ? params.sort : "wins";
  let entries: Awaited<ReturnType<typeof getLeaderboard>> = [];
  try {
    entries = await getLeaderboard(period, sort);
  } catch (error) {
    console.error("leaderboard failed", error);
  }
  const podium = entries.slice(0, 3);

  return (
    <div className="flex flex-col gap-6">
      <header className="panel relative overflow-hidden p-6 sm:p-8">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-gold/10 via-transparent to-violet/10" aria-hidden="true" />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Ranked play</p>
        <h1 className="mt-1 flex items-center gap-2 text-3xl font-black text-white sm:text-4xl">
          <Trophy className="h-7 w-7 text-gold" /> Leaderboards
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Rankings are computed only from finished matches recorded by the server. Guests keep session stats but
          appear on the leaderboard after upgrading to a registered account.
        </p>
      </header>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Leaderboard period">
          {PERIODS.map((entry) => (
            <Link
              key={entry.key}
              href={`/leaderboard?period=${entry.key}&sort=${sort}`}
              role="tab"
              aria-selected={period === entry.key}
              className={`btn h-9 min-h-0 px-3 py-1.5 text-xs ${period === entry.key ? "btn-primary" : "btn-secondary"}`}
            >
              {entry.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Leaderboard sort">
          {SORTS.map((entry) => (
            <Link
              key={entry.key}
              href={`/leaderboard?period=${period}&sort=${entry.key}`}
              role="tab"
              aria-selected={sort === entry.key}
              className={`btn h-9 min-h-0 px-3 py-1.5 text-xs ${sort === entry.key ? "btn-gold" : "btn-secondary"}`}
            >
              {entry.label}
            </Link>
          ))}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="panel p-10 text-center">
          <Medal className="mx-auto h-8 w-8 text-muted" />
          <h2 className="mt-3 text-lg font-bold text-white">No ranked results in this window</h2>
          <p className="mt-1 text-sm text-muted">Finish a match with registered accounts to appear here.</p>
          <Link href="/play" className="btn btn-primary mt-4">Play a match</Link>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {podium.map((entry, index) => (
              <article key={entry.id} className={`panel p-4 ${index === 0 ? "border-gold/40" : ""}`}>
                <div className="flex items-center justify-between">
                  <span className="chip">{index === 0 ? "🥇 Leader" : index === 1 ? "🥈 Second" : "🥉 Third"}</span>
                  {index === 0 ? <Crown className="h-4 w-4 text-gold" aria-hidden="true" /> : null}
                </div>
                <Link href={`/profile/${entry.username}`} className="mt-2 flex items-center gap-2 font-bold text-white hover:text-mint">
                  <span className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-ink text-lg">{entry.avatar}</span>
                  <span className="truncate">{entry.username}</span>
                </Link>
                <div className="mt-2 grid grid-cols-3 gap-1 text-center text-xs">
                  <div><p className="text-muted">Wins</p><p className="font-bold text-mint">{entry.wins}</p></div>
                  <div><p className="text-muted">Rate</p><p className="font-bold text-white">{entry.winRate}%</p></div>
                  <div><p className="text-muted">Rating</p><p className="font-bold text-gold">{entry.rating}</p></div>
                </div>
              </article>
            ))}
          </div>

          <div className="panel overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-panel2/60 text-[10px] uppercase tracking-[0.14em] text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-bold">Rank</th>
                  <th scope="col" className="px-3 py-2.5 font-bold">Player</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">Games</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">Wins</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">Win rate</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-bold">Earned</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-bold">Rating</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, index) => (
                  <tr key={entry.id} className="border-t border-line/70 hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 font-mono text-xs text-muted">{index + 1}</td>
                    <td className="px-3 py-2.5">
                      <Link href={`/profile/${entry.username}`} className="flex items-center gap-2 font-semibold text-white hover:text-mint">
                        <span className="grid h-7 w-7 place-items-center rounded-md bg-ink text-sm">{entry.avatar}</span>
                        <span className="truncate">{entry.username}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-right text-muted">{entry.gamesPlayed}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-mint">{entry.wins}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{entry.winRate}%</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">${entry.totalEarned.toLocaleString("en-US")}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-gold">{entry.rating}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <section className="panel-soft flex items-start gap-3 p-4 text-sm text-muted">
        <Target className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
        <p>
          Rating = 1000 + 30 × wins + total earnings / 1000. Weekly and monthly boards reset naturally as matches age
          out of the window. Only server-recorded, finished matches count — no client-submitted statistics.
        </p>
      </section>
    </div>
  );
}
