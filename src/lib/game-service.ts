import "server-only";
import { randomInt } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { gamePlayers, games, rooms, roomPlayers, worldEventLog, type GameRow } from "@/db/schema";
import { applyAction, createGame, ensureWorld, netWorth, pushEvent } from "@/lib/game/engine";
import { redactState } from "@/lib/game/world";
import { tickGame } from "@/lib/game/tick";
import type { EngineContext, GameAction, GameState } from "@/lib/game/types";

export function serverContext(): EngineContext {
  return {
    now: Date.now(),
    rng: () => randomInt(0, 1_000_000) / 1_000_000,
  };
}

async function finalizeGame(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], game: GameRow, state: GameState) {
  if (game.status === "finished") return;
  const survivors = state.players.filter((player) => !player.bankrupt).sort((a, b) => netWorth(state, b) - netWorth(state, a));
  const eliminated = state.players.filter((player) => player.bankrupt).sort((a, b) => b.order - a.order);
  const ordered = [...survivors, ...eliminated];
  const winner = state.players.find((player) => player.id === state.winnerId) ?? ordered[0];

  for (let index = 0; index < ordered.length; index += 1) {
    const player = ordered[index];
    await tx
      .update(gamePlayers)
      .set({ placement: index + 1, finalMoney: player.money, bankrupt: player.bankrupt })
      .where(and(eq(gamePlayers.gameId, game.id), eq(gamePlayers.seat, player.order)));
  }

  const winnerRow = winner
    ? await tx
        .select({ userId: gamePlayers.userId })
        .from(gamePlayers)
        .where(and(eq(gamePlayers.gameId, game.id), eq(gamePlayers.seat, winner.order), eq(gamePlayers.isAi, false)))
        .limit(1)
    : [];

  await tx
    .update(games)
    .set({
      status: "finished",
      winnerId: winnerRow[0]?.userId ?? null,
      winnerName: winner?.name ?? null,
      finishedAt: new Date(),
    })
    .where(eq(games.id, game.id));

  if (game.roomId) {
    await tx.update(rooms).set({ status: "finished", updatedAt: new Date() }).where(eq(rooms.id, game.roomId));
  }
}

async function persistState(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  game: GameRow,
  state: GameState,
): Promise<number> {
  const version = game.version + 1;
  const known = new Set((game.state.world?.history ?? []).map((entry) => entry.instanceId));
  const fresh = state.world.history.filter((entry) => !known.has(entry.instanceId));
  if (fresh.length > 0) {
    await tx
      .insert(worldEventLog)
      .values(
        fresh.map((entry) => ({
          gameId: game.id,
          instanceId: entry.instanceId,
          eventId: entry.eventId,
          name: entry.name,
          category: entry.category,
          rarity: entry.rarity,
          activatedAtLap: entry.activatedAtLap,
        })),
      )
      .onConflictDoNothing();
  }
  await tx
    .update(games)
    .set({ state, version, status: state.phase === "FINISHED" ? "finished" : "active" })
    .where(eq(games.id, game.id));
  if (state.phase === "FINISHED") await finalizeGame(tx, game, state);
  return version;
}

export interface GameView {
  id: string;
  version: number;
  status: string;
  state: GameState;
  viewerId: string;
  isMember: boolean;
}

export async function loadGameForViewer(gameId: string, userId: string): Promise<GameView | null> {
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(games).where(eq(games.id, gameId)).for("update").limit(1);
    const game = rows[0];
    if (!game) return null;
    const members = await tx
      .select({ userId: gamePlayers.userId })
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, gameId));
    const isMember = members.some((member) => member.userId === userId);
    let state = ensureWorld(game.state, serverContext());
    let version = game.version;
    if (game.status !== "finished") {
      const ticked = tickGame(state, serverContext());
      
      // Handle player reconnection: if this user was disconnected and converted to AI, restore them
      if (isMember) {
        const player = ticked.players.find((p) => p.id === userId);
        if (player && player.isAi && !player.bankrupt) {
          // Check if this player was originally human (has no aiDifficulty or was marked as disconnected)
          // Restore as human player
          player.isAi = false;
          player.aiDifficulty = undefined;
          player.isDisconnected = false;
          player.disconnectedAt = undefined;
          pushEvent(ticked, { type: "system", message: `${player.name} has reconnected.`, playerId: player.id });
        }
      }
      
      if (JSON.stringify(ticked) !== JSON.stringify(state)) {
        version = await persistState(tx, game, ticked);
      }
      state = ticked;
    }
    return {
      id: game.id,
      version,
      status: state.phase === "FINISHED" ? "finished" : game.status,
      state: redactState(state),
      viewerId: userId,
      isMember,
    };
  });
}

export async function performGameAction(
  gameId: string,
  userId: string,
  action: GameAction,
): Promise<{ ok: true; view: GameView } | { ok: false; error: string; status: number }> {
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(games).where(eq(games.id, gameId)).for("update").limit(1);
    const game = rows[0];
    if (!game) return { ok: false as const, error: "Game not found.", status: 404 };
    if (game.status === "finished" || game.state.phase === "FINISHED") {
      return { ok: false as const, error: "This match has finished.", status: 409 };
    }
    const members = await tx.select({ userId: gamePlayers.userId }).from(gamePlayers).where(eq(gamePlayers.gameId, gameId));
    if (!members.some((member) => member.userId === userId)) {
      return { ok: false as const, error: "You are not part of this game.", status: 403 };
    }
    const result = applyAction(ensureWorld(game.state, serverContext()), userId, action, serverContext());
    if (!result.ok) return { ok: false as const, error: result.error, status: 400 };
    const ticked = tickGame(result.state, serverContext());
    const version = await persistState(tx, game, ticked);
    return {
      ok: true as const,
      view: {
        id: game.id,
        version,
        status: ticked.phase === "FINISHED" ? "finished" : "active",
        state: redactState(ticked),
        viewerId: userId,
        isMember: true,
      },
    };
  });
}

export async function startGameForRoom(roomCode: string, hostId: string): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  return db.transaction(async (tx) => {
    const roomRows = await tx.select().from(rooms).where(eq(rooms.code, roomCode.toUpperCase())).for("update").limit(1);
    const room = roomRows[0];
    if (!room) return { ok: false as const, error: "Room not found." };
    if (room.hostId !== hostId) return { ok: false as const, error: "Only the host can start the match." };
    if (room.status !== "waiting") return { ok: false as const, error: "This room already started." };
    const members = await tx.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id)).orderBy(roomPlayers.seat);
    if (members.length < 2) return { ok: false as const, error: "At least 2 players are required." };
    if (members.some((member) => !member.isAi && !member.ready)) {
      return { ok: false as const, error: "Every player must be ready." };
    }
    const gameId = crypto.randomUUID();
    const state = createGame(
      {
        id: gameId,
        mode: room.mode as GameState["mode"],
        rules: room.rules,
        players: members.map((member) => ({
          id: member.userId ?? `ai-${member.id}`,
          name: member.name,
          avatar: member.avatar,
          isAi: member.isAi,
          aiDifficulty: (member.aiDifficulty as GameState["players"][number]["aiDifficulty"]) ?? undefined,
        })),
      },
      serverContext(),
    );
    await tx.insert(games).values({
      id: gameId,
      roomId: room.id,
      mode: room.mode,
      status: "active",
      state,
      version: 1,
    });
    await tx.insert(gamePlayers).values(
      members.map((member, index) => ({
        gameId,
        userId: member.userId,
        name: member.name,
        avatar: member.avatar,
        isAi: member.isAi,
        seat: index,
      })),
    );
    await tx.update(rooms).set({ status: "playing", gameId, updatedAt: new Date() }).where(eq(rooms.id, room.id));
    return { ok: true as const, gameId };
  });
}
