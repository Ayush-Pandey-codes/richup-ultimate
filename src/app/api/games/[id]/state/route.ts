import { jsonError, jsonOk, requireUser } from "@/lib/api";
import { loadGameForViewer } from "@/lib/game-service";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  try {
    const view = await loadGameForViewer(id, auth.user.id);
    if (!view) return jsonError("Game not found.", 404);
    if (!view.isMember) return jsonError("You are not part of this game.", 403);
    return jsonOk({ state: view.state, version: view.version, status: view.status, viewerId: view.viewerId });
  } catch (error) {
    console.error("state load failed", error);
    return jsonError("Could not load the match.", 500);
  }
}
