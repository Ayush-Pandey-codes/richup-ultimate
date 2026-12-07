import { jsonError, jsonOk, gameActionRateLimit, readJson, requireUser, securityHeaders } from "@/lib/api";
import { performGameAction } from "@/lib/game-service";
import { parseGameAction } from "@/lib/game/validation";

export const dynamic = "force-dynamic";

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  const { id } = await ctx.params;
  
  const rateLimitResult = await gameActionRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Too many actions. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
  const body = await readJson(request);
  const action = parseGameAction(body?.action);
  if (!action) return withSecurity(jsonError("Invalid action payload."));
  try {
    const result = await performGameAction(id, auth.user.id, action);
    if (!result.ok) return withSecurity(jsonError(result.error, result.status));
    return withSecurity(jsonOk({ state: result.view.state, version: result.view.version, status: result.view.status, viewerId: result.view.viewerId }));
  } catch (error) {
    console.error("action failed", error);
    return withSecurity(jsonError("The action could not be processed.", 500));
  }
}
