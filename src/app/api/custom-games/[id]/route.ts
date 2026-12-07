import { jsonError, jsonOk, strictRateLimit, readJson, requireUser, securityHeaders, verifyTurnstile } from "@/lib/api";
import { db } from "@/db";
import { customGames, rooms, roomPlayers } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { GameRules } from "@/lib/game/types";

export const dynamic = "force-dynamic";

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const rows = await db.select().from(customGames).where(eq(customGames.id, id)).limit(1);
    const game = rows[0];
    if (!game) return withSecurity(jsonError("Custom game not found.", 404));
    
    // Check if public or owned
    const auth = await requireUser();
    if ("error" in auth) {
      if (!game.isPublic) return withSecurity(jsonError("Custom game not found.", 404));
    } else if (game.ownerId !== auth.user.id && !game.isPublic) {
      return withSecurity(jsonError("Custom game not found.", 404));
    }
    
    return withSecurity(jsonOk({ game }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Failed to fetch custom game.", 500));
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const { id } = await ctx.params;
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) {
    return withSecurity(jsonError(`Too many requests. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  }

  // Verify Turnstile
  const body = await readJson(request);
  if (!body) return withSecurity(jsonError("Invalid request body.", 400));

  const turnstileToken = body.turnstileToken as string | undefined;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const verified = await verifyTurnstile(turnstileToken ?? null, ip);
  if (!verified) {
    return withSecurity(jsonError("Security check failed. Please try again.", 400));
  }

  try {
    const rows = await db.select().from(customGames).where(eq(customGames.id, id)).limit(1);
    const game = rows[0];
    if (!game) return withSecurity(jsonError("Custom game not found.", 404));
    if (game.ownerId !== auth.user.id) return withSecurity(jsonError("Not authorized.", 403));

    const { name, description, rules, boardMap, isPublic, maxPlayers } = body as {
      name?: string;
      description?: string;
      rules?: GameRules;
      boardMap?: string;
      isPublic?: boolean;
      maxPlayers?: number;
    };

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) {
      if (name.trim().length < 3 || name.trim().length > 60) {
        return withSecurity(jsonError("Name must be 3-60 characters.", 400));
      }
      updates.name = name.trim();
    }
    if (description !== undefined) updates.description = description?.trim().slice(0, 500) ?? null;
    if (rules !== undefined) updates.rules = rules;
    if (boardMap !== undefined) updates.boardMap = boardMap;
    if (isPublic !== undefined) updates.isPublic = isPublic;
    if (maxPlayers !== undefined) updates.maxPlayers = Math.min(8, Math.max(2, maxPlayers));

    await db.update(customGames).set(updates).where(eq(customGames.id, id));
    
    return withSecurity(jsonOk({ ok: true }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Failed to update custom game.", 500));
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const { id } = await ctx.params;
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) {
    return withSecurity(jsonError(`Too many requests. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  }

  try {
    const rows = await db.select().from(customGames).where(eq(customGames.id, id)).limit(1);
    const game = rows[0];
    if (!game) return withSecurity(jsonError("Custom game not found.", 404));
    if (game.ownerId !== auth.user.id) return withSecurity(jsonError("Not authorized.", 403));

    await db.delete(customGames).where(eq(customGames.id, id));
    
    return withSecurity(jsonOk({ ok: true }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Failed to delete custom game.", 500));
  }
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const { id } = await ctx.params;
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) {
    return withSecurity(jsonError(`Too many requests. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  }

  // Verify Turnstile
  const body = await readJson(request);
  if (!body) return withSecurity(jsonError("Invalid request body.", 400));

  const turnstileToken = body.turnstileToken as string | undefined;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const verified = await verifyTurnstile(turnstileToken ?? null, ip);
  if (!verified) {
    return withSecurity(jsonError("Security check failed. Please try again.", 400));
  }

  try {
    const rows = await db.select().from(customGames).where(eq(customGames.id, id)).limit(1);
    const game = rows[0];
    if (!game) return withSecurity(jsonError("Custom game not found.", 404));
    if (game.ownerId !== auth.user.id && !game.isPublic) return withSecurity(jsonError("Custom game not found.", 404));

    // Create a room from this custom game
    const roomCode = Array.from({ length: 6 }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 36)]).join("");
    
    const roomId = crypto.randomUUID();
    await db.insert(rooms).values({
      id: roomId,
      code: roomCode,
      name: game.name,
      hostId: auth.user.id,
      isPrivate: !game.isPublic,
      maxPlayers: game.maxPlayers,
      mode: "classic", // custom games use classic mode with custom rules
      status: "waiting",
      rules: game.rules,
    });

    // Add the creator as a player
    await db.insert(roomPlayers).values({
      id: crypto.randomUUID(),
      roomId,
      userId: auth.user.id,
      name: auth.user.username,
      avatar: auth.user.avatar,
      isAi: false,
      seat: 0,
      ready: true,
    });

    return withSecurity(jsonOk({ roomCode }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Failed to create room from custom game.", 500));
  }
}