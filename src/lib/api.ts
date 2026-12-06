import { getCurrentUser, type PublicUser } from "@/lib/auth";
import { ENGINEERRORS } from "@/lib/errors";

export function jsonError(error: string, status = 400): Response {
  return Response.json({ error }, { status });
}

export function jsonOk<T extends Record<string, unknown>>(data: T, status = 200): Response {
  return Response.json({ ...data }, { status });
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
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

export { ENGINEERRORS };
