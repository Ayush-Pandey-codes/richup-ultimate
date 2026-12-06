import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, gamePlayers } from "@/db/schema";
import { jsonError, jsonOk, rateLimit, readJson, requireUser, sanitizeChat } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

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
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  if (!(await isMember(id, auth.user.id))) return jsonError("You are not part of this game.", 403);
  const rows = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.gameId, id))
    .orderBy(asc(chatMessages.createdAt))
    .limit(80);
  return jsonOk({
    messages: rows.map((row) => ({
      id: row.id,
      name: row.name,
      userId: row.userId,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  if (!(await isMember(id, auth.user.id))) return jsonError("You are not part of this game.", 403);
  if (!rateLimit(`chat:${auth.user.id}`, 5, 10_000)) return jsonError("You are sending messages too quickly.", 429);
  const body = await readJson(request);
  const message = sanitizeChat(body?.body);
  if (!message) return jsonError("Write a message under 280 characters.");
  await db.insert(chatMessages).values({ gameId: id, userId: auth.user.id, name: auth.user.username, body: message });
  return jsonOk({ ok: true });
}
