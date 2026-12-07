"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  DoorOpen,
  Gavel,
  Loader2,
  LogIn,
  Plus,
  RefreshCw,
  Rocket,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { api, ensureSession, type SessionUser } from "@/lib/client";
import { useAuth, useToast } from "@/components/providers";
import { PlayNowButton } from "@/components/site/cta";
import { Spinner } from "@/components/site/ui";

interface PublicRoom {
  code: string;
  name: string;
  mode: string;
  hostName: string;
  players: number;
  maxPlayers: number;
}

interface RoomSummary {
  code: string;
  gameId: string | null;
  mode: string;
}

const MODE_LABEL: Record<string, string> = {
  classic: "Classic",
  quick: "Quick",
  long: "Long",
  expanded: "Expanded",
  "world-chaos": "World Chaos",
};

export default function LobbyClient({
  initialUser,
  initialRooms,
  activeGame,
}: {
  initialUser: SessionUser | null;
  initialRooms: PublicRoom[];
  activeGame: RoomSummary | null;
}) {
  const { user, setUser, loading } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const session = user ?? initialUser;
  const [rooms, setRooms] = useState(initialRooms);
  const [roomName, setRoomName] = useState("");
  const [mode, setMode] = useState("classic");
  const [boardMap, setBoardMap] = useState("classic");
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [isPrivate, setIsPrivate] = useState(true);
  const [teamsEnabled, setTeamsEnabled] = useState(false);
  const [teamCount, setTeamCount] = useState(2);
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refreshRooms = useCallback(async () => {
    if (!session) return;
    setRefreshing(true);
    try {
      const data = await api<{ rooms: PublicRoom[] }>("/api/rooms");
      setRooms(data.rooms);
    } catch {
      // keep previous list
    } finally {
      setRefreshing(false);
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => void refreshRooms(), 7000);
    return () => clearInterval(timer);
  }, [session, refreshRooms]);

  async function start(label: string, task: () => Promise<void>) {
    setBusy(label);
    try {
      await task();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Something went wrong.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function createRoom() {
    await start("create", async () => {
      const activeUser = await ensureSession();
      setUser(activeUser);
      if (activeUser.isGuest) {
        toast("Please sign up to create rooms. Guests can only join via code.", "error");
        return;
      }
      const data = await api<{ room: { code: string } }>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({ name: roomName || undefined, mode, maxPlayers, isPrivate, rules: { boardMap, teamsEnabled, teamCount } }),
      });
      router.push(`/room/${data.room.code}`);
    });
  }

  async function quickPlay() {
    await start("quick", async () => {
      const activeUser = await ensureSession();
      setUser(activeUser);
      if (activeUser.isGuest) {
        toast("Please sign up for quick play. Guests can only join via code.", "error");
        return;
      }
      const data = await api<{ room: { code: string } }>("/api/matchmaking", {
        method: "POST",
        body: JSON.stringify({ mode }),
      });
      router.push(`/room/${data.room.code}`);
    });
  }

  async function join(code: string) {
    await start("join", async () => {
      const activeUser = await ensureSession();
      setUser(activeUser);
      const data = await api<{ room: { code: string } }>("/api/rooms/join", {
        method: "POST",
        body: JSON.stringify({ code: code.trim().toUpperCase() }),
      });
      router.push(`/room/${data.room.code}`);
    });
  }

  if (loading && !session) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Spinner label="Preparing the lobby" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-5 py-12">
        <div className="panel p-7 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-mint/30 bg-mint/10 text-mint">
            <Sparkles className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-3xl font-black text-white">Take a seat at the table</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Start instantly as a guest — no email needed. Or sign in to keep your rating, match history and friends.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <PlayNowButton className="btn btn-primary px-6" label="Play as guest" />
            <Link href="/login" className="btn btn-secondary px-6">
              Sign in
            </Link>
            <Link href="/signup" className="btn btn-ghost px-6">
              Create account
            </Link>
          </div>
        </div>
        <p className="text-center text-xs text-muted">Guest sessions persist for 30 days on this device.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-mint">Game lobby</p>
          <h1 className="mt-1 text-3xl font-black text-white">Choose your table</h1>
          <p className="mt-1 text-sm text-muted">
            Playing as <span className="font-semibold text-slate-200">{session.username}</span>
            {session.isGuest && (
              <>
                {" "}· guest session{" "}
                <Link href="/signup" className="font-semibold text-mint hover:underline">
                  upgrade
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {activeGame?.gameId && (
            <Link href={`/game/${activeGame.gameId}`} className="btn btn-gold">
              <Rocket className="h-4 w-4" /> Rejoin match
            </Link>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => void refreshRooms()} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="panel flex flex-col p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Zap className="h-5 w-5 text-gold" /> Quick play
          </h2>
          <p className="mt-1 flex-1 text-sm text-muted">Get matched into an open public table with the same rule set.</p>
          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="quick-mode" className="label">Game mode</label>
              <select id="quick-mode" className="input" value={mode} onChange={(event) => setMode(event.target.value)}>
                <option value="classic">Classic</option>
                <option value="quick">Quick game</option>
                <option value="long">Long game</option>
                <option value="expanded">Expanded (investments)</option>
                <option value="world-chaos">World Chaos</option>
              </select>
            </div>
            <button type="button" className="btn btn-primary w-full" onClick={() => void quickPlay()} disabled={busy === "quick"}>
              {busy === "quick" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              Find a match
            </button>
          </div>
        </section>

        <section className="panel flex flex-col p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Plus className="h-5 w-5 text-mint" /> Create a room
          </h2>
          <p className="mt-1 flex-1 text-sm text-muted">Private invite link, custom capacity and full host controls.</p>
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void createRoom();
            }}
          >
            <div>
              <label htmlFor="room-name" className="label">Room name</label>
              <input id="room-name" className="input" placeholder="Friday night table" maxLength={60} value={roomName} onChange={(event) => setRoomName(event.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="room-mode" className="label">Mode</label>
                <select id="room-mode" className="input" value={mode} onChange={(event) => setMode(event.target.value)}>
                  <option value="classic">Classic</option>
                  <option value="quick">Quick</option>
                  <option value="long">Long</option>
                  <option value="expanded">Expanded</option>
                  <option value="world-chaos">World Chaos</option>
                </select>
              </div>
              <div>
                <label htmlFor="room-board" className="label">Board Map</label>
                <select id="room-board" className="input" value={boardMap} onChange={(event) => setBoardMap(event.target.value)}>
                  <option value="classic">Classic</option>
                  <option value="world">World Tour</option>
                  <option value="death-valley">Death Valley</option>
                  <option value="lucky-wheel">Lucky Wheel</option>
                  <option value="world-wonders">World Wonders</option>
                </select>
              </div>
              <div>
                <label htmlFor="room-size" className="label">Players</label>
                <select id="room-size" className="input" value={maxPlayers} onChange={(event) => setMaxPlayers(Number(event.target.value))}>
                  {[2, 3, 4, 5, 6, 7, 8].map((count) => (
                    <option key={count} value={count}>{count}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-ink/50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-400">Teams</p>
              <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={teamsEnabled} onChange={(event) => setTeamsEnabled(event.target.checked)} />
                Enable teams
              </label>
              <div className="mt-2">
                <label htmlFor="room-team-count" className="label">Teams</label>
                <select id="room-team-count" className="input" value={teamCount} onChange={(event) => setTeamCount(Number(event.target.value))} disabled={!teamsEnabled}>
                  <option value="2">2 teams (4v4 max)</option>
                  <option value="3">3 teams</option>
                  <option value="4">4 teams</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={isPrivate} onChange={(event) => setIsPrivate(event.target.checked)} />
              Private room (invite only)
            </label>
            <button type="submit" className="btn btn-secondary w-full" disabled={busy === "create"}>
              {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create room
            </button>
          </form>
        </section>

        <section className="panel flex flex-col p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <LogIn className="h-5 w-5 text-sky" /> Join with a code
          </h2>
          <p className="mt-1 flex-1 text-sm text-muted">Got an invite? Enter the six-character room code.</p>
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (joinCode.trim().length >= 4) void join(joinCode);
            }}
          >
            <div>
              <label htmlFor="join-code" className="label">Room code</label>
              <input
                id="join-code"
                className="input text-center font-mono text-lg uppercase tracking-[0.4em]"
                placeholder="ABC123"
                maxLength={8}
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              />
            </div>
            <button type="submit" className="btn btn-secondary w-full" disabled={busy === "join" || joinCode.trim().length < 4}>
              {busy === "join" ? <Loader2 className="h-4 w-4 animate-spin" /> : <DoorOpen className="h-4 w-4" />}
              Join room
            </button>
          </form>
        </section>
      </div>

      <section className="panel">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Users className="h-5 w-5 text-violet" /> Open public tables
          </h2>
          <span className="chip">{rooms.length} open</span>
        </div>
        {rooms.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-muted">
            No public rooms waiting right now. Create one or use quick play to start a fresh table.
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {rooms.map((room) => (
              <li key={room.code} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{room.name}</p>
                  <p className="text-xs text-muted">
                    Host {room.hostName} · {MODE_LABEL[room.mode] ?? room.mode} · {room.players}/{room.maxPlayers} players
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="chip font-mono">{room.code}</span>
                  <button type="button" className="btn btn-secondary h-9 min-h-0 px-3 py-1.5 text-xs" onClick={() => void join(room.code)} disabled={busy === "join"}>
                    Join table
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Gavel, title: "Auctions on by default", body: "Declining a deed opens a live auction with server timers." },
          { icon: Users, title: "2 to 8 seats", body: "Hosts can add AI rivals at easy, medium or hard difficulty." },
          { icon: Copy, title: "Invite with one link", body: "Share the room code or copy the invite URL from the room." },
          { icon: Sparkles, title: "Living World", body: "Forecasts and global events reshape rents every five laps. Expanded and Chaos add investments." },
        ].map((item) => (
          <div key={item.title} className="panel-soft flex items-start gap-3 p-4">
            <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
            <div>
              <p className="text-sm font-bold text-white">{item.title}</p>
              <p className="text-xs text-muted">{item.body}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
