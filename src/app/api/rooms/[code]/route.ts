import { z } from "zod";
import { jsonError, jsonOk, rateLimit, strictRateLimit, readJson, requireUser, securityHeaders } from "@/lib/api";
import {
  addAiOpponent,
  getRoomView,
  leaveRoom,
  removeAiOpponent,
  toggleReady,
  updateRoomSettings,
} from "@/lib/room-service";
import { startGameForRoom } from "@/lib/game-service";
import { createRoomSchema } from "@/lib/game/validation";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ code: string }> };

const postSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ready") }),
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("leave") }),
  z.object({ action: z.literal("add-ai"), difficulty: z.enum(["easy", "medium", "hard"]) }),
  z.object({ action: z.literal("remove-ai"), memberId: z.string().uuid() }),
]);

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function GET(_request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  const { code } = await ctx.params;
  const room = await getRoomView(code, auth.user.id);
  if (!room) return withSecurity(jsonError("Room not found.", 404));
  const isMember = room.players.some((player) => player.userId === auth.user.id);
  if (!isMember && room.isPrivate && room.status !== "waiting") {
    return withSecurity(jsonError("This private room is not open to spectators.", 403));
  }
  return withSecurity(jsonOk({ room, isMember }));
}

export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  const { code } = await ctx.params;
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Slow down a moment. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
  const body = await readJson(request);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) return withSecurity(jsonError("Unsupported room action."));
  try {
    switch (parsed.data.action) {
      case "ready": {
        const room = await toggleReady(code, auth.user.id);
        return withSecurity(jsonOk({ room }));
      }
      case "start": {
        const result = await startGameForRoom(code, auth.user.id);
        if (!result.ok) return withSecurity(jsonError(result.error, 400));
        const room = await getRoomView(code, auth.user.id);
        return withSecurity(jsonOk({ gameId: result.gameId, room }));
      }
      case "leave": {
        const room = await getRoomView(code, auth.user.id);
        if (room?.status === "playing") return withSecurity(jsonError("You cannot leave a live match.", 409));
        await leaveRoom(code, auth.user.id);
        return withSecurity(jsonOk({ ok: true }));
      }
      case "add-ai": {
        const avatars = ["🤖", "👾", "🛸", "🧠"];
        const room = await addAiOpponent(code, auth.user.id, parsed.data.difficulty, avatars[Math.floor(Math.random() * avatars.length)]);
        return withSecurity(jsonOk({ room }));
      }
      case "remove-ai": {
        const room = await removeAiOpponent(code, auth.user.id, parsed.data.memberId);
        return withSecurity(jsonOk({ room }));
      }
    }
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Room action failed.", 400));
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  const { code } = await ctx.params;
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Slow down a moment. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));
  
  const body = await readJson(request);
  const parsed = createRoomSchema.safeParse(body ?? {});
  if (!parsed.success) return withSecurity(jsonError(parsed.error.issues[0]?.message ?? "Invalid settings."));
  try {
    const room = await updateRoomSettings(code, auth.user.id, parsed.data);
    return withSecurity(jsonOk({ room }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Could not save settings.", 400));
  }
}
