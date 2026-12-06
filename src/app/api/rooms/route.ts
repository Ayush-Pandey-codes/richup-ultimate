import { jsonError, jsonOk, rateLimit, readJson, requireUser } from "@/lib/api";
import { createRoom, getActiveRoomForUser, listPublicRooms } from "@/lib/room-service";
import { getCurrentUser } from "@/lib/auth";
import { createRoomSchema } from "@/lib/game/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const rooms = await listPublicRooms();
  const user = await getCurrentUser();
  const activeGame = user ? await getActiveRoomForUser(user.id) : null;
  return jsonOk({ rooms, activeGame });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  if (!rateLimit(`rooms:create:${auth.user.id}`, 8, 60_000)) return jsonError("You are creating rooms too quickly.", 429);
  const body = await readJson(request);
  const parsed = createRoomSchema.safeParse(body ?? {});
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid room settings.");
  try {
    const room = await createRoom({ host: auth.user, ...parsed.data });
    return jsonOk({ room });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not create the room.", 500);
  }
}

export const runtime = "nodejs";