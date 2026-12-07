import { getCurrentUser, type PublicUser } from "@/lib/auth";
import { ENGINEERRORS } from "@/lib/errors";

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

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/** Small in-process rate limiter. Sufficient for single-node deployments. */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

/** Stricter rate limit for sensitive endpoints (auth, purchases). */
export function strictRateLimit(key: string, limit: number, windowMs: number): boolean {
  return rateLimit(`strict:${key}`, limit, windowMs);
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

export { ENGINEERRORS };

/** Security headers for API responses. */
export function securityHeaders(): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-XSS-Protection": "1; mode=block",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}
