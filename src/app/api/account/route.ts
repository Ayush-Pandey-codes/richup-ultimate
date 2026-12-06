import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { clearSession, isUniqueViolation, toPublicUser } from "@/lib/auth";
import { jsonError, jsonOk, rateLimit, readJson, requireUser } from "@/lib/api";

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

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  if (!rateLimit(`account:${auth.user.id}`, 10, 60_000)) return jsonError("Slow down a moment.", 429);
  const body = await readJson(request);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return jsonError("Choose a username of 3-20 characters and a valid avatar.");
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
    return jsonOk({ user: toPublicUser(updated[0]) });
  } catch (error) {
    if (isUniqueViolation(error)) return jsonError("That username is taken.", 409);
    throw error;
  }
}

export async function DELETE() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  await db.delete(users).where(eq(users.id, auth.user.id));
  await clearSession();
  return jsonOk({ ok: true });
}
