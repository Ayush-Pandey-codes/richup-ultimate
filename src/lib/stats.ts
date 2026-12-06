import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { gamePlayers, games, users, worldEventLog } from "@/db/schema";

export interface ProfileStats {
  gamesPlayed: number;
  wins: number;
  winRate: number;
  totalEarned: number;
  bestPlacement: number;
  favoriteMode: string | null;
  worldEventsExperienced: number;
}

export async function getUserStats(userId: string): Promise<ProfileStats> {
  const rows = await db
    .select({
      gamesPlayed: sql<number>`count(*)::int`,
      wins: sql<number>`count(*) filter (where ${gamePlayers.placement} = 1)::int`,
      totalEarned: sql<number>`coalesce(sum(${gamePlayers.finalMoney}), 0)::int`,
      bestPlacement: sql<number>`coalesce(min(${gamePlayers.placement}), 0)::int`,
    })
    .from(gamePlayers)
    .innerJoin(games, eq(games.id, gamePlayers.gameId))
    .where(and(eq(gamePlayers.userId, userId), eq(games.status, "finished")));

  const modes = await db
    .select({ mode: games.mode, count: sql<number>`count(*)::int` })
    .from(gamePlayers)
    .innerJoin(games, eq(games.id, gamePlayers.gameId))
    .where(and(eq(gamePlayers.userId, userId), eq(games.status, "finished")))
    .groupBy(games.mode)
    .orderBy(desc(sql`count(*)`))
    .limit(1);

  const worldRows = await db
    .select({ count: sql<number>`count(distinct ${worldEventLog.id})::int` })
    .from(worldEventLog)
    .innerJoin(gamePlayers, eq(gamePlayers.gameId, worldEventLog.gameId))
    .where(eq(gamePlayers.userId, userId));

  const row = rows[0] ?? { gamesPlayed: 0, wins: 0, totalEarned: 0, bestPlacement: 0 };
  const gamesPlayed = Number(row.gamesPlayed);
  const wins = Number(row.wins);
  return {
    gamesPlayed,
    wins,
    winRate: gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 1000) / 10 : 0,
    totalEarned: Number(row.totalEarned),
    bestPlacement: Number(row.bestPlacement),
    favoriteMode: modes[0]?.mode ?? null,
    worldEventsExperienced: Number(worldRows[0]?.count ?? 0),
  };
}

export interface MatchHistoryEntry {
  gameId: string;
  mode: string;
  finishedAt: string | null;
  winnerName: string | null;
  placement: number | null;
  finalMoney: number;
  bankrupt: boolean;
  playerCount: number;
}

export async function getMatchHistory(userId: string, limit = 12): Promise<MatchHistoryEntry[]> {
  const rows = await db
    .select({
      gameId: games.id,
      mode: games.mode,
      finishedAt: games.finishedAt,
      winnerName: games.winnerName,
      placement: gamePlayers.placement,
      finalMoney: gamePlayers.finalMoney,
      bankrupt: gamePlayers.bankrupt,
      playerCount: sql<number>`(select count(*)::int from ${gamePlayers} gp2 where gp2.game_id = ${games.id})`,
    })
    .from(gamePlayers)
    .innerJoin(games, eq(games.id, gamePlayers.gameId))
    .where(and(eq(gamePlayers.userId, userId), eq(games.status, "finished")))
    .orderBy(desc(games.finishedAt))
    .limit(limit);
  return rows.map((row) => ({
    ...row,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    playerCount: Number(row.playerCount),
  }));
}

export type LeaderboardPeriod = "week" | "month" | "all";
export type LeaderboardSort = "wins" | "rating" | "earned";

export interface LeaderboardEntry {
  id: string;
  username: string;
  avatar: string;
  gamesPlayed: number;
  wins: number;
  winRate: number;
  totalEarned: number;
  rating: number;
}

export async function getLeaderboard(period: LeaderboardPeriod = "all", sort: LeaderboardSort = "wins"): Promise<LeaderboardEntry[]> {
  const cutoff =
    period === "week" ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) : period === "month" ? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) : null;

  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      avatar: users.avatar,
      gamesPlayed: sql<number>`count(*)::int`,
      wins: sql<number>`count(*) filter (where ${gamePlayers.placement} = 1)::int`,
      totalEarned: sql<number>`coalesce(sum(${gamePlayers.finalMoney}), 0)::int`,
    })
    .from(gamePlayers)
    .innerJoin(games, eq(games.id, gamePlayers.gameId))
    .innerJoin(users, eq(users.id, gamePlayers.userId))
    .where(and(eq(games.status, "finished"), eq(users.isGuest, false), cutoff ? gte(games.finishedAt, cutoff) : undefined))
    .groupBy(users.id)
    .limit(100);

  const entries = rows.map((row) => {
    const gamesPlayed = Number(row.gamesPlayed);
    const wins = Number(row.wins);
    const totalEarned = Number(row.totalEarned);
    return {
      ...row,
      gamesPlayed,
      wins,
      totalEarned,
      winRate: gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 1000) / 10 : 0,
      rating: 1000 + wins * 30 + Math.round(totalEarned / 1000),
    };
  });

  entries.sort((a, b) => {
    if (sort === "earned") return b.totalEarned - a.totalEarned;
    if (sort === "rating") return b.rating - a.rating;
    return b.wins - a.wins || b.winRate - a.winRate;
  });
  return entries.slice(0, 50);
}

export async function getUserByUsername(username: string) {
  const rows = await db.select().from(users).where(eq(users.usernameLower, username.toLowerCase())).limit(1);
  return rows[0] ?? null;
}
