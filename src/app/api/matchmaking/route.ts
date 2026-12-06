import { jsonError, jsonOk, rateLimit, readJson, requireUser } from "@/lib/api";
import { quickMatch } from "@/lib/room-service";
import { modeSchema } from "@/lib/game/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  if (!rateLimit(`matchmaking:${auth.user.id}`, 10, 30_000)) return jsonError("Too many matchmaking attempts.", 429);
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
