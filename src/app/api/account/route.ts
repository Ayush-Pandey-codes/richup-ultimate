import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { clearSession, isUniqueViolation, toPublicUser } from "@/lib/auth";
import { jsonError, jsonOk, strictRateLimit, readJson, requireUser, securityHeaders } from "@/lib/api";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .regex(/^[A-Za-z0-9_ -]+$/)
    .optional(),
  avatar: z.string().min(1).max(8).optional(),
});

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Slow down a moment. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  const body = await readJson(request);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return withSecurity(jsonError("Choose a username of 3-20 characters and a valid avatar."));
  try {
    const updated = await db
      .update(users)
      .set({
        ...(parsed.data.username
          ? { username: parsed.data.username, usernameLower: parsed.data.username.toLowerCase() }
          : {}),
        ...(parsed.data.avatar ? { avatar: parsed.data.avatar } : {}),
      })
      .where(eq(users.id, auth.user.id))
      .returning();
    return withSecurity(jsonOk({ user: toPublicUser(updated[0]) }));
  } catch (error) {
    if (isUniqueViolation(error)) return withSecurity(jsonError("That username is taken.", 409));
    throw error;
  }
}

export async function DELETE(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Too many requests. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
  await db.delete(users).where(eq(users.id, auth.user.id));
  await clearSession();
  return withSecurity(jsonOk({ ok: true }));
}
