import { getCurrentUser } from "@/lib/auth";
import { getActiveRoomForUser, listPublicRooms } from "@/lib/room-service";
import LobbyClient from "./lobby-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lobby — Richup Ultimate" };

export default async function PlayPage() {
  const user = await getCurrentUser();
  let rooms: Awaited<ReturnType<typeof listPublicRooms>> = [];
  let activeGame: Awaited<ReturnType<typeof getActiveRoomForUser>> = null;
  try {
    if (user) {
      rooms = await listPublicRooms();
      activeGame = await getActiveRoomForUser(user.id);
    }
  } catch (error) {
    console.error("lobby load failed", error);
  }
  return <LobbyClient initialUser={user} initialRooms={rooms} activeGame={activeGame} />;
}
