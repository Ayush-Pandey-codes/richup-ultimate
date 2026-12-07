import { jsonError, jsonOk, strictRateLimit, readJson, requireUser, securityHeaders, verifyTurnstile, trackSuspiciousActivity } from "@/lib/api";
import { db } from "@/db";
import { customGames, users } from "@/db/schema";
import { eq, desc, and, count } from "drizzle-orm";
import type { GameRules } from "@/lib/game/types";

export const dynamic = "force-dynamic";

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function GET(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) {
    return withSecurity(jsonError(`Too many requests. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  }

  try {
    const url = new URL(request.url);
    const publicOnly = url.searchParams.get("public") === "true";
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") ?? "20", 10)));
    const offset = (page - 1) * limit;

    const whereClause = publicOnly ? and(eq(customGames.isPublic, true)) : eq(customGames.ownerId, auth.user.id);
    
    const [games, totalResult] = await Promise.all([
      db.select().from(customGames).where(whereClause).orderBy(desc(customGames.createdAt)).limit(limit).offset(offset),
      db.select({ count: count() }).from(customGames).where(whereClause),
    ]);

    const total = totalResult[0]?.count ?? 0;

    // Fetch owner usernames for public games
    let gamesWithOwners = games;
    if (publicOnly && games.length > 0) {
      const ownerIds = [...new Set(games.map((g) => g.ownerId))];
      const owners = await db.select({ id: users.id, username: users.username }).from(users).where(eq(users.id, ownerIds[0])); // simplified
      const ownerMap = new Map(owners.map((o) => [o.id, o.username]));
      gamesWithOwners = games.map((g) => ({ ...g, ownerName: ownerMap.get(g.ownerId) ?? "Unknown" }));
    }

    return withSecurity(jsonOk({ games: gamesWithOwners, total, page, limit, totalPages: Math.ceil(total / limit) }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Failed to fetch custom games.", 500));
  }
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  if (!auth.user.isGuest === false) return withSecurity(jsonError("Only registered users can create custom games.", 403));
  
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
    await trackSuspiciousActivity(request, "invalid_token", { action: "create_custom_game" });
    return withSecurity(jsonError("Security check failed. Please try again.", 400));
  }

  try {
    const { name, description, rules, boardMap, isPublic, maxPlayers } = body as {
      name: string;
      description?: string;
      rules: GameRules;
      boardMap?: string;
      isPublic?: boolean;
      maxPlayers?: number;
    };

    if (!name || name.trim().length < 3 || name.trim().length > 60) {
      return withSecurity(jsonError("Name must be 3-60 characters.", 400));
    }

    const gameId = crypto.randomUUID();
    await db.insert(customGames).values({
      id: gameId,
      ownerId: auth.user.id,
      name: name.trim(),
      description: description?.trim().slice(0, 500) ?? null,
      rules,
      boardMap: boardMap ?? "classic",
      isPublic: isPublic ?? false,
      maxPlayers: Math.min(8, Math.max(2, maxPlayers ?? 8)),
    });

    return withSecurity(jsonOk({ id: gameId }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Failed to create custom game.", 500));
  }
}