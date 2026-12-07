import { jsonError, jsonOk, standardRateLimit, readJson, requireUser, securityHeaders } from "@/lib/api";
import { quickMatch } from "@/lib/room-service";
import { modeSchema } from "@/lib/game/validation";

export const dynamic = "force-dynamic";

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
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Too many matchmaking attempts. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
  const body = await readJson(request);
  const parsed = modeSchema.safeParse(body?.mode ?? "classic");
  if (!parsed.success) return jsonError("Unknown game mode.");
  try {
    const room = await quickMatch(auth.user, parsed.data);
    return jsonOk({ room });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Matchmaking failed.", 500);
  }
}
