import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadGameForViewer } from "@/lib/game-service";
import GameClient from "./game-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Match — Richup Ultimate" };

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/game/${id}`);
  let view: Awaited<ReturnType<typeof loadGameForViewer>> = null;
  try {
    view = await loadGameForViewer(id, user.id);
  } catch (error) {
    console.error("game load failed", error);
  }
  if (!view) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <div className="panel p-7">
          <h1 className="text-2xl font-black text-white">Match not found</h1>
          <p className="mt-2 text-sm text-muted">This table has closed. Start a fresh match from the lobby.</p>
          <Link href="/play" className="btn btn-primary mt-5 w-full">Back to lobby</Link>
        </div>
      </div>
    );
  }
  if (!view.isMember) redirect("/play");
  return <GameClient gameId={view.id} initial={view.state} initialVersion={view.version} viewerId={user.id} />;
}
