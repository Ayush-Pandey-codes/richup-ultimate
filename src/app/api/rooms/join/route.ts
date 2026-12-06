import { z } from "zod";
import { jsonError, jsonOk, rateLimit, readJson, requireUser } from "@/lib/api";
import { joinRoom } from "@/lib/room-service";

export const dynamic = "force-dynamic";

const schema = z.object({ code: z.string().trim().min(4).max(8) });

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  if (!rateLimit(`rooms:join:${auth.user.id}`, 12, 60_000)) return jsonError("Too many join attempts.", 429);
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
