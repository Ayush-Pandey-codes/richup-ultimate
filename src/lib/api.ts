import { getCurrentUser, type PublicUser } from "@/lib/auth";
import { ENGINEERRORS } from "@/lib/errors";
import { db } from "@/db";
import { eq, gt } from "drizzle-orm";
import { rateLimitBuckets, suspiciousActivity } from "@/db/schema";

export function jsonError(error: string, status = 400): Response {
  return Response.json({ error }, { status });
}

export function jsonOk<T extends Record<string, unknown>>(data: T, status = 200): Response {
  return Response.json({ ...data }, { status });
}

export async function readJson(request: Request, maxSize = 1024 * 1024): Promise<Record<string, unknown> | null> {
  try {
    const contentLength = request.headers.get("content-length");
    if (contentLength && parseInt(contentLength, 10) > maxSize) return null;
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<{ user: PublicUser } | { error: Response }> {
  const user = await getCurrentUser();
  if (!user) return { error: jsonError("Sign in to continue.", 401) };
  return { user };
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "unknown";
}

interface RateLimitConfig {
  limit: number;
  windowMs: number;
  blockDurationMs?: number;
}

const RATE_LIMIT_TIERS: Record<string, RateLimitConfig> = {
  strict: { limit: 10, windowMs: 60_000, blockDurationMs: 300_000 },      // 10/min, 5min block
  standard: { limit: 60, windowMs: 60_000, blockDurationMs: 60_000 },     // 60/min, 1min block
  loose: { limit: 200, windowMs: 60_000 },                                // 200/min
  auth: { limit: 5, windowMs: 60_000, blockDurationMs: 900_000 },         // 5/min, 15min block
  gameAction: { limit: 30, windowMs: 10_000 },                            // 30/10sec
};

const memoryBuckets = new Map<string, { count: number; resetAt: number; blockedUntil?: number }>();

async function checkDbRateLimit(key: string, tier: RateLimitConfig): Promise<{ allowed: boolean; retryAfter?: number }> {
  const now = new Date();
  const nowMs = now.getTime();
  try {
    const rows = await db.select().from(rateLimitBuckets).where(eq(rateLimitBuckets.key, key)).limit(1);
    const bucket = rows[0];
    if (!bucket || bucket.resetAt.getTime() < nowMs) {
      await db.insert(rateLimitBuckets).values({
        key,
        count: 1,
        resetAt: new Date(nowMs + tier.windowMs),
        blockedUntil: null,
      });
      return { allowed: true };
    }
    if (bucket.blockedUntil && bucket.blockedUntil.getTime() > nowMs) {
      return { allowed: false, retryAfter: Math.ceil((bucket.blockedUntil.getTime() - nowMs) / 1000) };
    }
    if (bucket.count >= tier.limit) {
      if (tier.blockDurationMs) {
        await db.update(rateLimitBuckets)
          .set({ blockedUntil: new Date(nowMs + tier.blockDurationMs) })
          .where(eq(rateLimitBuckets.key, key));
      }
      return { allowed: false, retryAfter: tier.blockDurationMs ? Math.ceil(tier.blockDurationMs / 1000) : Math.ceil(tier.windowMs / 1000) };
    }
    await db.update(rateLimitBuckets).set({ count: bucket.count + 1 }).where(eq(rateLimitBuckets.key, key));
    return { allowed: true };
  } catch {
    // Fallback to memory if DB fails
    return checkMemoryRateLimit(key, tier);
  }
}

function checkMemoryRateLimit(key: string, tier: RateLimitConfig): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + tier.windowMs });
    return { allowed: true };
  }
  if (bucket.blockedUntil && bucket.blockedUntil > now) {
    return { allowed: false, retryAfter: Math.ceil((bucket.blockedUntil - now) / 1000) };
  }
  if (bucket.count >= tier.limit) {
    if (tier.blockDurationMs) {
      bucket.blockedUntil = now + tier.blockDurationMs;
    }
    return { allowed: false, retryAfter: tier.blockDurationMs ? Math.ceil(tier.blockDurationMs / 1000) : Math.ceil(tier.windowMs / 1000) };
  }
  bucket.count += 1;
  return { allowed: true };
}

export async function rateLimit(request: Request, tierName: keyof typeof RATE_LIMIT_TIERS = "standard"): Promise<{ allowed: boolean; retryAfter?: number }> {
  const ip = getClientIp(request);
  const key = `${tierName}:${ip}`;
  const tier = RATE_LIMIT_TIERS[tierName];
  return checkDbRateLimit(key, tier);
}

export async function strictRateLimit(request: Request): Promise<{ allowed: boolean; retryAfter?: number }> {
  return rateLimit(request, "strict");
}

export async function authRateLimit(request: Request): Promise<{ allowed: boolean; retryAfter?: number }> {
  return rateLimit(request, "auth");
}

export async function gameActionRateLimit(request: Request): Promise<{ allowed: boolean; retryAfter?: number }> {
  return rateLimit(request, "gameAction");
}

export async function standardRateLimit(request: Request): Promise<{ allowed: boolean; retryAfter?: number }> {
  return rateLimit(request, "standard");
}

// Suspicious activity tracking
export async function trackSuspiciousActivity(
  request: Request,
  type: "failed_login" | "failed_signup" | "invalid_token" | "rate_limit_exceeded" | "invalid_payload" | "sql_injection_attempt",
  details?: Record<string, unknown>
): Promise<void> {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "unknown";
  try {
    await db.insert(suspiciousActivity).values({
      ip,
      userAgent,
      type,
      details: details ? JSON.stringify(details) : null,
      createdAt: new Date(),
    });
  } catch {
    // Silently fail - monitoring shouldn't break requests
  }
}

// Turnstile/CAPTCHA verification
export async function verifyTurnstile(token: string | null, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) return true; // Skip if not configured
  try {
    const formData = new FormData();
    formData.append("secret", secret);
    formData.append("response", token);
    formData.append("remoteip", ip);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: formData,
    });
    const result = await response.json();
    return result.success === true;
  } catch {
    return false;
  }
}

export function sanitizeChat(body: unknown): string | null {
  if (typeof body !== "string") return null;
  const cleaned = body
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);
  if (cleaned.length < 1) return null;
  return cleaned;
}

export function sanitizeInput(input: unknown, maxLength = 1000): string | null {
  if (typeof input !== "string") return null;
  const cleaned = input
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
  if (cleaned.length < 1) return null;
  return cleaned;
}

export function validateUUID(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(value) ? value : null;
}

export function validateRoomCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().toUpperCase().slice(0, 8);
  if (!/^[A-Z0-9]{4,8}$/.test(cleaned)) return null;
  return cleaned;
}

export function validateUsername(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().slice(0, 24);
  if (!/^[A-Za-z0-9_ -]+$/.test(cleaned) || cleaned.length < 3) return null;
  return cleaned;
}

export function validateEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().toLowerCase().slice(0, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return null;
  return cleaned;
}

export function securityHeaders(): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-XSS-Protection": "1; mode=block",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com;",
  };
}

export { ENGINEERRORS };
