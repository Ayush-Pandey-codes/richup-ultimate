import { jsonError, jsonOk, rateLimit, readJson, requireUser } from "@/lib/api";
import { performGameAction } from "@/lib/game-service";
import { parseGameAction } from "@/lib/game/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  if (!rateLimit(`game:action:${auth.user.id}`, 60, 10_000)) return jsonError("Too many actions. Slow down.", 429);
  const body = await readJson(request);
  const action = parseGameAction(body?.action);
  if (!action) return jsonError("Invalid action payload.");
  try {
    const result = await performGameAction(id, auth.user.id, action);
    if (!result.ok) return jsonError(result.error, result.status);
    return jsonOk({ state: result.view.state, version: result.view.version, status: result.view.status, viewerId: result.view.viewerId });
  } catch (error) {
    console.error("action failed", error);
    return jsonError("The action could not be processed.", 500);
  }
}
