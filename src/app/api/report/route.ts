import { z } from "zod";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { jsonError, jsonOk, standardRateLimit, readJson, requireUser, securityHeaders } from "@/lib/api";

export const dynamic = "force-dynamic";

const schema = z.object({
  reportedName: z.string().trim().min(1).max(24),
  gameId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(3).max(280),
});

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const rateLimitResult = await standardRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Too many reports submitted. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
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
