import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { rooms, roomPlayers, users } from "@/db/schema";
import { MODE_RULES, type GameMode, type GameRules } from "@/lib/game/types";
import type { PublicUser } from "@/lib/auth";

export interface RoomMemberView {
  id: string;
  userId: string | null;
  name: string;
  avatar: string;
  seat: number;
  ready: boolean;
  isAi: boolean;
  aiDifficulty: string | null;
  isHost: boolean;
}

export interface RoomView {
  id: string;
  code: string;
  name: string;
  hostId: string;
  hostName: string;
  isPrivate: boolean;
  maxPlayers: number;
  mode: GameMode;
  status: string;
  rules: GameRules;
  gameId: string | null;
  players: RoomMemberView[];
  viewerIsHost: boolean;
  createdAt: string;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  let code = "";
  for (let index = 0; index < 6; index += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function rulesForMode(mode: GameMode, overrides: Partial<GameRules> = {}): GameRules {
  return { ...(MODE_RULES[mode] ?? MODE_RULES.classic), ...overrides };
}

export async function getRoomView(code: string, viewerId: string): Promise<RoomView | null> {
  const roomRows = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  const room = roomRows[0];
  if (!room) return null;
  const hostRows = await db.select({ username: users.username }).from(users).where(eq(users.id, room.hostId)).limit(1);
  const members = await db.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id)).orderBy(roomPlayers.seat);
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    hostId: room.hostId,
    hostName: hostRows[0]?.username ?? "Host",
    isPrivate: room.isPrivate,
    maxPlayers: room.maxPlayers,
    mode: room.mode as GameMode,
    status: room.status,
    rules: room.rules,
    gameId: room.gameId,
    players: members.map((member) => ({
      id: member.id,
      userId: member.userId,
      name: member.name,
      avatar: member.avatar,
      seat: member.seat,
      ready: member.ready || member.isAi,
      isAi: member.isAi,
      aiDifficulty: member.aiDifficulty,
      isHost: member.userId === room.hostId || (member.isAi && member.name === room.name),
    })),
    viewerIsHost: room.hostId === viewerId,
    createdAt: room.createdAt.toISOString(),
  };
}

export async function createRoom(opts: {
  host: PublicUser;
  name?: string;
  mode?: GameMode;
  maxPlayers?: number;
  isPrivate?: boolean;
  rules?: Partial<GameRules>;
}): Promise<RoomView> {
  const mode = opts.mode ?? "classic";
  const maxPlayers = Math.min(8, Math.max(2, opts.maxPlayers ?? 4));
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateRoomCode();
    try {
      const inserted = await db
        .insert(rooms)
        .values({
          code,
          name: opts.name?.slice(0, 60) || `${opts.host.username}'s table`,
          hostId: opts.host.id,
          isPrivate: opts.isPrivate ?? true,
          maxPlayers,
          mode,
          rules: rulesForMode(mode, opts.rules ?? {}),
        })
        .returning();
      const room = inserted[0];
      await db.insert(roomPlayers).values({
        roomId: room.id,
        userId: opts.host.id,
        name: opts.host.username,
        avatar: opts.host.avatar,
        seat: 0,
        ready: true,
      });
      const view = await getRoomView(room.code, opts.host.id);
      if (view) return view;
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505") {
        continue;
      }
      throw error;
    }
  }
  throw new Error("Could not allocate a room code. Please retry.");
}

export async function joinRoom(code: string, user: PublicUser): Promise<RoomView> {
  const roomId = await db.transaction(async (tx) => {
    const roomRows = await tx.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).for("update").limit(1);
    const room = roomRows[0];
    if (!room) throw new Error("Room not found.");
    const members = await tx.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id)).orderBy(roomPlayers.seat);
    const existing = members.find((member) => member.userId === user.id);
    if (existing) return room.id;
    if (room.status !== "waiting") throw new Error("This match has already started.");
    if (members.length >= room.maxPlayers) throw new Error("This room is full.");
    const nextSeat = members.reduce((max, member) => Math.max(max, member.seat), -1) + 1;
    await tx.insert(roomPlayers).values({
      roomId: room.id,
      userId: user.id,
      name: user.username,
      avatar: user.avatar,
      seat: nextSeat,
      ready: false,
    });
    await tx.update(rooms).set({ updatedAt: new Date() }).where(eq(rooms.id, room.id));
    return room.id;
  });
  void roomId;
  const view = await getRoomView(code, user.id);
  if (!view) throw new Error("Room not found.");
  return view;
}

export async function toggleReady(code: string, userId: string): Promise<RoomView> {
  const roomRows = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  const room = roomRows[0];
  if (!room) throw new Error("Room not found.");
  const members = await db.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id));
  const member = members.find((entry) => entry.userId === userId);
  if (!member) throw new Error("You are not in this room.");
  await db.update(roomPlayers).set({ ready: !member.ready }).where(eq(roomPlayers.id, member.id));
  const view = await getRoomView(code, userId);
  if (!view) throw new Error("Room not found.");
  return view;
}

export async function leaveRoom(code: string, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const roomRows = await tx.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).for("update").limit(1);
    const room = roomRows[0];
    if (!room) return;
    const members = await tx.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id));
    const member = members.find((entry) => entry.userId === userId);
    if (!member) return;
    await tx.delete(roomPlayers).where(eq(roomPlayers.id, member.id));
    const remainingHumans = members.filter((entry) => entry.userId !== userId && !entry.isAi);
    if (room.hostId === userId) {
      if (remainingHumans.length === 0) {
        await tx.delete(rooms).where(eq(rooms.id, room.id));
        return;
      }
      await tx.update(rooms).set({ hostId: remainingHumans[0].userId!, updatedAt: new Date() }).where(eq(rooms.id, room.id));
    }
    await tx.update(rooms).set({ updatedAt: new Date() }).where(eq(rooms.id, room.id));
  });
}

export async function addAiOpponent(
  code: string,
  hostId: string,
  difficulty: "easy" | "medium" | "hard",
  avatar: string,
): Promise<RoomView> {
  await db.transaction(async (tx) => {
    const roomRows = await tx.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).for("update").limit(1);
    const room = roomRows[0];
    if (!room) throw new Error("Room not found.");
    if (room.hostId !== hostId) throw new Error("Only the host can add opponents.");
    if (room.status !== "waiting") throw new Error("This match has already started.");
    const members = await tx.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id));
    if (members.length >= room.maxPlayers) throw new Error("This room is full.");
    const nextSeat = members.reduce((max, member) => Math.max(max, member.seat), -1) + 1;
    const count = members.filter((member) => member.isAi).length + 1;
    await tx.insert(roomPlayers).values({
      roomId: room.id,
      name: `Bot ${count} · ${difficulty[0].toUpperCase()}${difficulty.slice(1)}`,
      avatar,
      seat: nextSeat,
      ready: true,
      isAi: true,
      aiDifficulty: difficulty,
    });
    await tx.update(rooms).set({ updatedAt: new Date() }).where(eq(rooms.id, room.id));
  });
  const view = await getRoomView(code, hostId);
  if (!view) throw new Error("Room not found.");
  return view;
}

export async function removeAiOpponent(code: string, hostId: string, memberId: string): Promise<RoomView> {
  const roomRows = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  const room = roomRows[0];
  if (!room) throw new Error("Room not found.");
  if (room.hostId !== hostId) throw new Error("Only the host can remove opponents.");
  const members = await db.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id));
  const member = members.find((entry) => entry.id === memberId);
  if (!member) throw new Error("Opponent not found.");
  if (!member.isAi) throw new Error("You can only remove AI opponents here.");
  await db.delete(roomPlayers).where(eq(roomPlayers.id, member.id));
  const view = await getRoomView(code, hostId);
  if (!view) throw new Error("Room not found.");
  return view;
}

export async function updateRoomSettings(
  code: string,
  hostId: string,
  patch: { name?: string; maxPlayers?: number; isPrivate?: boolean; mode?: GameMode; rules?: Partial<GameRules> },
): Promise<RoomView> {
  const roomRows = await db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).limit(1);
  const room = roomRows[0];
  if (!room) throw new Error("Room not found.");
  if (room.hostId !== hostId) throw new Error("Only the host can change settings.");
  if (room.status !== "waiting") throw new Error("Settings are locked after the match starts.");
  const members = await db.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id));
  const maxPlayers = patch.maxPlayers ? Math.min(8, Math.max(2, patch.maxPlayers)) : room.maxPlayers;
  if (maxPlayers < members.length) throw new Error("Player limit cannot be below the current player count.");
  const mode = patch.mode ?? (room.mode as GameMode);
  const rules = rulesForMode(mode, patch.rules ?? (mode === room.mode ? room.rules : {}));
  await db
    .update(rooms)
    .set({
      name: patch.name?.slice(0, 60) ?? room.name,
      maxPlayers,
      isPrivate: patch.isPrivate ?? room.isPrivate,
      mode,
      rules,
      updatedAt: new Date(),
    })
    .where(eq(rooms.id, room.id));
  const view = await getRoomView(code, hostId);
  if (!view) throw new Error("Room not found.");
  return view;
}

export async function quickMatch(user: PublicUser, mode?: GameMode): Promise<RoomView> {
  const candidates = await db
    .select({
      code: rooms.code,
      hostId: rooms.hostId,
      maxPlayers: rooms.maxPlayers,
      mode: rooms.mode,
      count: sql<number>`(select count(*)::int from ${roomPlayers} where ${roomPlayers.roomId} = ${rooms.id})`,
    })
    .from(rooms)
    .where(and(eq(rooms.status, "waiting"), eq(rooms.isPrivate, false)))
    .orderBy(desc(rooms.createdAt))
    .limit(25);

  const match = candidates.find(
    (room) =>
      room.count < room.maxPlayers &&
      (!mode || room.mode === mode) &&
      // avoid dumping the player into their own room
      room.hostId !== user.id,
  );
  if (match) {
    try {
      return await joinRoom(match.code, user);
    } catch {
      // fall through to creating a fresh room
    }
  }
  return createRoom({ host: user, mode: mode ?? "classic", maxPlayers: 4, isPrivate: false, name: "Quick Play" });
}

export async function listPublicRooms(): Promise<
  { code: string; name: string; mode: string; hostName: string; players: number; maxPlayers: number }[]
> {
  const rows = await db
    .select({
      code: rooms.code,
      name: rooms.name,
      mode: rooms.mode,
      hostName: users.username,
      maxPlayers: rooms.maxPlayers,
      players: sql<number>`(select count(*)::int from ${roomPlayers} where ${roomPlayers.roomId} = ${rooms.id})`,
    })
    .from(rooms)
    .innerJoin(users, eq(users.id, rooms.hostId))
    .where(and(eq(rooms.status, "waiting"), eq(rooms.isPrivate, false)))
    .orderBy(desc(rooms.createdAt))
    .limit(20);
  return rows.map((row) => ({ ...row, players: Number(row.players) }));
}

export async function getActiveRoomForUser(userId: string): Promise<{ code: string; gameId: string; mode: string; status: string } | null> {
  const rows = await db
    .select({ code: rooms.code, gameId: rooms.gameId, mode: rooms.mode, status: rooms.status })
    .from(rooms)
    .innerJoin(roomPlayers, eq(roomPlayers.roomId, rooms.id))
    .where(and(eq(roomPlayers.userId, userId), eq(rooms.status, "playing")))
    .limit(1);
  const row = rows[0];
  if (!row || !row.gameId) return null;
  return { code: row.code, gameId: row.gameId, mode: row.mode, status: row.status };
}
