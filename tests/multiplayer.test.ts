import { afterAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "../src/db";
import { games, rooms, users } from "../src/db/schema";
import { addAiOpponent, createRoom, getRoomView, joinRoom, toggleReady } from "../src/lib/room-service";
import { syncWorld } from "../src/lib/game/world";
import { eq } from "drizzle-orm";
import { loadGameForViewer, performGameAction, startGameForRoom } from "../src/lib/game-service";
import type { PublicUser } from "../src/lib/auth";

const suffix = Math.random().toString(36).slice(2, 8);
const createdUsers: string[] = [];
const createdRooms: string[] = [];
const createdGames: string[] = [];

async function makeUser(prefix: string): Promise<PublicUser> {
  const username = `${prefix}${suffix}`.slice(0, 20);
  const [row] = await db
    .insert(users)
    .values({ username, usernameLower: username.toLowerCase(), avatar: "🦊", isGuest: true })
    .returning();
  createdUsers.push(row.id);
  return {
    id: row.id,
    username: row.username,
    avatar: row.avatar,
    isGuest: true,
    email: null,
    emailVerified: false,
    createdAt: row.createdAt.toISOString(),
  };
}

afterAll(async () => {
  if (createdGames.length) await db.delete(games).where(inArray(games.id, createdGames));
  if (createdRooms.length) await db.delete(rooms).where(inArray(rooms.id, createdRooms));
  if (createdUsers.length) await db.delete(users).where(inArray(users.id, createdUsers));
});

describe("multiplayer rooms and actions", () => {
  it("creates, fills and starts a server-authoritative match", async () => {
    const host = await makeUser("host");
    const rival = await makeUser("rival");
    const outsider = await makeUser("outsider");

    const room = await createRoom({ host, mode: "classic", maxPlayers: 4, isPrivate: true });
    createdRooms.push(room.id);
    expect(room.code).toHaveLength(6);
    expect(room.players).toHaveLength(1);
    expect(room.viewerIsHost).toBe(true);

    const joined = await joinRoom(room.code, rival);
    expect(joined.players).toHaveLength(2);
    expect(joined.players.some((player) => player.userId === rival.id)).toBe(true);

    const blocked = await startGameForRoom(room.code, host.id);
    expect(blocked.ok).toBe(false);

    await toggleReady(room.code, rival.id);
    await addAiOpponent(room.code, host.id, "hard", "🤖");
    const readyRoom = await getRoomView(room.code, host.id);
    expect(readyRoom?.players).toHaveLength(3);

    const started = await startGameForRoom(room.code, host.id);
    if (!started.ok) throw new Error(started.error);
    createdGames.push(started.gameId);

    const view = await loadGameForViewer(started.gameId, host.id);
    expect(view).not.toBeNull();
    expect(view?.isMember).toBe(true);
    expect(view?.state.players).toHaveLength(3);
    expect(view?.state.players.some((player) => player.isAi)).toBe(true);

    const outsiderView = await loadGameForViewer(started.gameId, outsider.id);
    expect(outsiderView?.isMember).toBe(false);

    const rejected = await performGameAction(started.gameId, outsider.id, { type: "roll" });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.status).toBe(403);

    const beforeVersion = view?.version ?? 0;
    const roll = await performGameAction(started.gameId, host.id, { type: "roll" });
    expect(roll.ok).toBe(true);
    if (roll.ok) {
      expect(roll.view.version).toBeGreaterThan(beforeVersion);
      expect(Number.isInteger(roll.view.state.dice?.[0] ?? NaN)).toBe(true);
      for (const player of roll.view.state.players) expect(player.money).toBeGreaterThanOrEqual(0);
    }

    const readyCheck = await getRoomView(room.code, host.id);
    expect(readyCheck?.status).toBe("playing");
    expect(readyCheck?.gameId).toBe(started.gameId);
  });

  it("rejects joining a full room and accepts reconnection for members", async () => {
    const host = await makeUser("full");
    const rival = await makeUser("fill");
    const extra = await makeUser("extra");
    const room = await createRoom({ host, mode: "quick", maxPlayers: 2, isPrivate: true });
    createdRooms.push(room.id);
    await joinRoom(room.code, rival);
    await expect(joinRoom(room.code, extra)).rejects.toThrow(/full/i);
    const rejoined = await joinRoom(room.code, rival);
    expect(rejoined.players.filter((player) => player.userId === rival.id)).toHaveLength(1);
  });

  it("serialises concurrent actions without corrupting the snapshot", async () => {
    const host = await makeUser("race");
    const rival = await makeUser("race2");
    const room = await createRoom({ host, mode: "classic", maxPlayers: 2, isPrivate: true });
    createdRooms.push(room.id);
    await joinRoom(room.code, rival);
    await toggleReady(room.code, rival.id);
    const started = await startGameForRoom(room.code, host.id);
    if (!started.ok) throw new Error(started.error);
    createdGames.push(started.gameId);

    const before = await loadGameForViewer(started.gameId, host.id);
    const results = await Promise.all([
      performGameAction(started.gameId, host.id, { type: "roll" }),
      performGameAction(started.gameId, host.id, { type: "roll" }),
    ]);
    const successes = results.filter((result) => result.ok).length;
    expect(successes).toBeGreaterThanOrEqual(1);
    const after = await loadGameForViewer(started.gameId, host.id);
    expect(after).not.toBeNull();
    expect(after!.version).toBe((before?.version ?? 0) + successes);
    expect(after!.state.players.every((player) => player.money >= 0)).toBe(true);
  });
});

describe("Living World over the network boundary", () => {
  it("creates a world-enabled match, persists the clock and redacts pending events", async () => {
    const host = await makeUser("world");
    const rival = await makeUser("world2");
    const room = await createRoom({ host, mode: "world-chaos", maxPlayers: 2, isPrivate: true });
    createdRooms.push(room.id);
    await joinRoom(room.code, rival);
    await toggleReady(room.code, rival.id);
    const started = await startGameForRoom(room.code, host.id);
    if (!started.ok) throw new Error(started.error);
    createdGames.push(started.gameId);

    const view = await loadGameForViewer(started.gameId, host.id);
    expect(view?.state.world.enabled).toBe(true);
    expect(view?.state.world.nextEventLap).toBe(3);

    // Force a forecast into the persisted snapshot, then read it back as a client.
    const snapshot = structuredClone(view!.state);
    snapshot.world.globalLaps = 2;
    snapshot.world.pending = null;
    syncWorld(snapshot, { now: Date.now(), rng: () => 0.5 });
    expect(snapshot.world.pending).not.toBeNull();
    await db.update(games).set({ state: snapshot }).where(eq(games.id, started.gameId));

    const redacted = await loadGameForViewer(started.gameId, rival.id);
    expect(redacted?.state.world.pending?.event.name).toBe("Unannounced event");
    expect(redacted?.state.world.pending?.reveal.category).toBeTruthy();
    expect(redacted?.state.world.pending?.reveal.districts.length).toBeGreaterThan(0);
  });
});
