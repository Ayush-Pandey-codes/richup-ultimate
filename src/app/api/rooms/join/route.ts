import { z } from "zod";
import { jsonError, jsonOk, standardRateLimit, readJson, requireUser, securityHeaders } from "@/lib/api";
import { joinRoom } from "@/lib/room-service";

export const dynamic = "force-dynamic";

const schema = z.object({ code: z.string().trim().min(4).max(8) });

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
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Too many join attempts. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
  const body = await readJson(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("Enter a valid room code.");
  try {
    const room = await joinRoom(parsed.data.code, auth.user);
    return jsonOk({ room });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not join the room.", 400);
  }
}
