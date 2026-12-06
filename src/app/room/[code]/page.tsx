import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getRoomView } from "@/lib/room-service";
import RoomClient from "./room-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Room — Richup Ultimate" };

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const normalized = code.toUpperCase();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/room/${normalized}`);
  let room: Awaited<ReturnType<typeof getRoomView>> = null;
  try {
    room = await getRoomView(normalized, user.id);
  } catch (error) {
    console.error("room load failed", error);
  }
  return <RoomClient code={normalized} initialRoom={room} user={user} />;
}
