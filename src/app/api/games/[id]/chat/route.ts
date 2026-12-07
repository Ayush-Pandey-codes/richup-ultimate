import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, gamePlayers } from "@/db/schema";
import { jsonError, jsonOk, standardRateLimit, readJson, requireUser, sanitizeChat, securityHeaders } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

async function isMember(gameId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: gamePlayers.id })
    .from(gamePlayers)
    .where(and(eq(gamePlayers.gameId, gameId), eq(gamePlayers.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function GET(_request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  const { id } = await ctx.params;
  if (!(await isMember(id, auth.user.id))) return withSecurity(jsonError("You are not part of this game.", 403));
  const rows = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.gameId, id))
    .orderBy(asc(chatMessages.createdAt))
    .limit(80);
  return withSecurity(jsonOk({
    messages: rows.map((row) => ({
      id: row.id,
      name: row.name,
      userId: row.userId,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
    })),
  }));
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  const { id } = await ctx.params;
  if (!(await isMember(id, auth.user.id))) return withSecurity(jsonError("You are not part of this game.", 403));
  
  const rateLimitResult = await standardRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`You are sending messages too quickly. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
  const body = await readJson(request);
  const message = sanitizeChat(body?.body);
  if (!message) return withSecurity(jsonError("Write a message under 280 characters."));
  await db.insert(chatMessages).values({ gameId: id, userId: auth.user.id, name: auth.user.username, body: message });
  return withSecurity(jsonOk({ ok: true }));
}
