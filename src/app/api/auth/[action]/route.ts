import { randomBytes } from "node:crypto";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import {
  clearSession,
  getCurrentUser,
  hashPassword,
  isUniqueViolation,
  issueSession,
  randomAvatar,
  randomGuestName,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";
import { jsonError, jsonOk, authRateLimit, readJson, verifyTurnstile, trackSuspiciousActivity, securityHeaders } from "@/lib/api";
import { credentialsSchema, loginSchema } from "@/lib/game/validation";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ action: string }> };

const EMAIL_DELIVERY = process.env.EMAIL_DELIVERY ?? "manual";

function verificationUrl(token: string): string {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base}/api/auth/verify?token=${token}`;
}

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function GET(request: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  if (action === "me") {
    const user = await getCurrentUser();
    return withSecurity(jsonOk({ user }));
  }
  if (action === "verify") {
    const requestUrl = new URL(request.url);
    const token = requestUrl.searchParams.get("token");
    if (!token) return withSecurity(jsonError("Missing verification token."));
    const rows = await db.select().from(users).where(eq(users.verificationToken, token)).limit(1);
    const user = rows[0];
    if (!user) return withSecurity(jsonError("This verification link is invalid or already used.", 404));
    await db.update(users).set({ emailVerified: true, verificationToken: null }).where(eq(users.id, user.id));
    return Response.redirect(new URL("/profile?verified=1", process.env.APP_URL ?? requestUrl.origin));
  }
  return withSecurity(jsonError("Unknown auth action.", 404));
}

export async function POST(request: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  
  // Apply auth rate limit
  const rateLimitResult = await authRateLimit(request);
  if (!rateLimitResult.allowed) {
    await trackSuspiciousActivity(request, "rate_limit_exceeded", { action, ip });
    return withSecurity(jsonError(`Too many attempts. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  }

  if (action === "guest") {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const username = randomGuestName();
      try {
        const inserted = await db
          .insert(users)
          .values({
            username,
            usernameLower: username.toLowerCase(),
            avatar: randomAvatar(),
            isGuest: true,
          })
          .returning();
        const user = inserted[0];
        await issueSession(user.id);
        return withSecurity(jsonOk({ user: toPublicUser(user) }));
      } catch (error) {
        if (isUniqueViolation(error)) continue;
        throw error;
      }
    }
    return withSecurity(jsonError("Could not create a guest session. Please retry.", 500));
  }

  if (action === "logout") {
    await clearSession();
    return withSecurity(jsonOk({ ok: true }));
  }

  const body = await readJson(request);
  if (!body) return withSecurity(jsonError("Invalid request body."));

  // Verify Turnstile for sensitive actions
  const turnstileToken = body.turnstileToken as string | undefined;
  if (["register", "upgrade", "login"].includes(action)) {
    const verified = await verifyTurnstile(turnstileToken ?? null, ip);
    if (!verified) {
      await trackSuspiciousActivity(request, "invalid_token", { action, ip });
      return withSecurity(jsonError("Security check failed. Please try again.", 400));
    }
  }

  if (action === "register" || action === "upgrade") {
    const parsed = credentialsSchema.safeParse(body);
    if (!parsed.success) {
      return withSecurity(jsonError(parsed.error.issues[0]?.message ?? "Check your account details."));
    }
    const existingUser = await getCurrentUser();
    const token = randomBytes(24).toString("base64url");
    try {
      if (action === "upgrade") {
        if (!existingUser) return withSecurity(jsonError("Start a guest session first.", 401));
        if (!existingUser.isGuest) return withSecurity(jsonError("This account is already registered.", 409));
        const updated = await db
          .update(users)
          .set({
            username: parsed.data.username,
            usernameLower: parsed.data.username.toLowerCase(),
            email: parsed.data.email,
            passwordHash: await hashPassword(parsed.data.password),
            isGuest: false,
            verificationToken: token,
            emailVerified: false,
          })
          .where(eq(users.id, existingUser.id))
          .returning();
        const user = updated[0];
        return withSecurity(jsonOk({ user: toPublicUser(user), verifyUrl: EMAIL_DELIVERY === "manual" ? verificationUrl(token) : null }));
      }
      const inserted = await db
        .insert(users)
        .values({
          username: parsed.data.username,
          usernameLower: parsed.data.username.toLowerCase(),
          email: parsed.data.email,
          passwordHash: await hashPassword(parsed.data.password),
          isGuest: false,
          avatar: randomAvatar(),
          verificationToken: token,
        })
        .returning();
      const user = inserted[0];
      if (existingUser) await db.delete(sessions).where(eq(sessions.userId, existingUser.id));
      await issueSession(user.id);
      return withSecurity(jsonOk({ user: toPublicUser(user), verifyUrl: EMAIL_DELIVERY === "manual" ? verificationUrl(token) : null }));
    } catch (error) {
      if (isUniqueViolation(error)) {
        await trackSuspiciousActivity(request, "failed_signup", { action, ip, identifier: parsed.data.username });
        return withSecurity(jsonError("That username or email is already registered.", 409));
      }
      throw error;
    }
  }

  if (action === "login") {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return withSecurity(jsonError("Enter your email or username and password."));
    const identifier = parsed.data.identifier.toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(or(eq(users.usernameLower, identifier), eq(users.email, identifier)))
      .limit(1);
    const user = rows[0];
    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      await trackSuspiciousActivity(request, "failed_login", { action, ip, identifier });
      return withSecurity(jsonError("Incorrect credentials.", 401));
    }
    if (user.isGuest) return withSecurity(jsonError("This account has no password. Create a new account.", 400));
    await issueSession(user.id);
    return withSecurity(jsonOk({ user: toPublicUser(user) }));
  }

  return withSecurity(jsonError("Unknown auth action.", 404));
}
