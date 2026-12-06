import { z } from "zod";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { jsonError, jsonOk, rateLimit, readJson, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

const schema = z.object({
  reportedName: z.string().trim().min(1).max(24),
  gameId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(3).max(280),
});

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  if (!rateLimit(`report:${auth.user.id}`, 5, 60_000)) return jsonError("Too many reports submitted.", 429);
  const body = await readJson(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("Describe the problem in a few words.");
  await db.insert(reports).values({
    reporterId: auth.user.id,
    reportedName: parsed.data.reportedName,
    gameId: parsed.data.gameId ?? null,
    reason: parsed.data.reason,
  });
  return jsonOk({ ok: true });
}
