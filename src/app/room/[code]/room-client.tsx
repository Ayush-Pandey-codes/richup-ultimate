"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  ClipboardCopy,
  Crown,
  Loader2,
  Play,
  Settings2,
  Share2,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { api, type SessionUser } from "@/lib/client";
import { useToast } from "@/components/providers";
import type { RoomView } from "@/lib/room-service";

interface SettingsState {
  name: string;
  maxPlayers: number;
  isPrivate: boolean;
  mode: string;
  boardMap: string;
  startingMoney: number;
  goSalary: number;
  auctionsEnabled: boolean;
  rentMultiplier: number;
  jailFine: number;
  turnTimerSeconds: number;
  worldEventsEnabled: boolean;
  investmentsEnabled: boolean;
  eventFrequencyLoops: number;
  teamsEnabled: boolean;
  teamCount: number;
}

export default function RoomClient({
  code,
  initialRoom,
  user,
}: {
  code: string;
  initialRoom: RoomView | null;
  user: SessionUser;
}) {
  const router = useRouter();
  const toast = useToast();
  const [room, setRoom] = useState<RoomView | null>(initialRoom);
  const [busy, setBusy] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState(`/room/${code}`);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<SettingsState | null>(null);

  useEffect(() => {
    setInviteLink(`${window.location.origin}/room/${code}`);
  }, [code]);

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ room: RoomView }>(`/api/rooms/${code}`);
      setRoom(data.room);
    } catch (error) {
      if (error instanceof Error && error.message.includes("not found")) setRoom(null);
    }
  }, [code]);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), 2500);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (room?.status === "playing" && room.gameId) router.push(`/game/${room.gameId}`);
  }, [room?.status, room?.gameId, router]);

  useEffect(() => {
    if (room && room.viewerIsHost) {
      setSettings({
        name: room.name,
        maxPlayers: room.maxPlayers,
        isPrivate: room.isPrivate,
        mode: room.mode,
        boardMap: room.rules.boardMap,
        startingMoney: room.rules.startingMoney,
        goSalary: room.rules.goSalary,
        auctionsEnabled: room.rules.auctionsEnabled,
        rentMultiplier: room.rules.rentMultiplier,
        jailFine: room.rules.jailFine,
        turnTimerSeconds: room.rules.turnTimerSeconds,
        worldEventsEnabled: room.rules.worldEventsEnabled,
        investmentsEnabled: room.rules.investmentsEnabled,
        eventFrequencyLoops: room.rules.eventFrequencyLoops,
        teamsEnabled: room.rules.teamsEnabled ?? false,
        teamCount: room.rules.teamCount ?? 2,
      });
    }
  }, [room]);

  async function act(label: string, action: string, extra: Record<string, unknown> = {}) {
    setBusy(label);
    try {
      const data = await api<{ room: RoomView; gameId?: string }>(`/api/rooms/${code}`, {
        method: "POST",
        body: JSON.stringify({ action, ...extra }),
      });
      if (data.room) setRoom(data.room);
      if (data.gameId) {
        toast("Match started. Good luck!", "success");
        router.push(`/game/${data.gameId}`);
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : "Action failed.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function saveSettings() {
    if (!settings) return;
    setBusy("settings");
    try {
      const data = await api<{ room: RoomView }>(`/api/rooms/${code}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: settings.name,
          maxPlayers: settings.maxPlayers,
          isPrivate: settings.isPrivate,
          mode: settings.mode,
          rules: {
            boardMap: settings.boardMap,
            startingMoney: settings.startingMoney,
            goSalary: settings.goSalary,
            auctionsEnabled: settings.auctionsEnabled,
            rentMultiplier: settings.rentMultiplier,
            jailFine: settings.jailFine,
            turnTimerSeconds: settings.turnTimerSeconds,
            worldEventsEnabled: settings.worldEventsEnabled,
            investmentsEnabled: settings.investmentsEnabled,
            eventFrequencyLoops: settings.eventFrequencyLoops,
            teamsEnabled: settings.teamsEnabled,
            teamCount: settings.teamCount,
          },
        }),
      });
      setRoom(data.room);
      toast("Room settings saved.", "success");
      setSettingsOpen(false);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save settings.", "error");
    } finally {
      setBusy(null);
    }
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <div className="panel p-7">
          <h1 className="text-2xl font-black text-white">Room not found</h1>
          <p className="mt-2 text-sm text-muted">The code {code} is invalid or the room was closed by its host.</p>
          <Link href="/play" className="btn btn-primary mt-5 w-full">
            Back to lobby
          </Link>
        </div>
      </div>
    );
  }

  const humans = room.players.filter((player) => !player.isAi);
  const ready = room.players.every((player) => player.ready || player.isAi);
  const isMember = room.players.some((player) => player.userId === user.id);
  const viewer = room.players.find((player) => player.userId === user.id);
  const canStart = room.viewerIsHost && room.players.length >= 2 && ready;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <Link href="/play" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Lobby
          </Link>
          <h1 className="text-3xl font-black text-white">{room.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="chip">{room.mode} rules</span>
            <span className="chip">{room.players.length}/{room.maxPlayers} seats</span>
            <span className="chip">{room.isPrivate ? "Private" : "Public"}</span>
            <span className={`chip ${room.status === "waiting" ? "border-mint/40 bg-mint/10 text-mint" : ""}`}>{room.status}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(inviteLink);
                toast("Invite link copied.", "success");
              } catch {
                toast(`Share this code: ${room.code}`, "info");
              }
            }}
          >
            <ClipboardCopy className="h-4 w-4" /> Copy invite link
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy === "leave"}
            onClick={async () => {
              setBusy("leave");
              try {
                await api(`/api/rooms/${code}`, { method: "POST", body: JSON.stringify({ action: "leave" }) });
                router.push("/play");
              } catch (error) {
                toast(error instanceof Error ? error.message : "Could not leave.", "error");
                setBusy(null);
              }
            }}
          >
            {busy === "leave" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Leave
          </button>
        </div>
      </header>

      {/* Invite Code Section - prominently displayed */}
      <div className="panel p-5 bg-gradient-to-r from-ink/80 to-ink/60 border-gold/30">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-sky">Room Code</span>
            <span className="font-mono text-2xl sm:text-3xl tracking-[0.4em] bg-black/40 px-4 py-2 rounded-lg border border-gold/30 text-gold select-all" style={{ letterSpacing: "0.4em" }}>
              {room.code}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(inviteLink);
                  toast("Invite link copied!", "success");
                } catch {
                  await navigator.clipboard.writeText(room.code);
                  toast(`Code copied: ${room.code}`, "success");
                }
              }}
            >
              <ClipboardCopy className="h-4 w-4" /> Copy Code
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(inviteLink);
                  toast("Full invite link copied!", "success");
                } catch {
                  toast(`Link: ${inviteLink}`, "info");
                }
              }}
            >
              <ClipboardCopy className="h-4 w-4" /> Copy Link
            </button>
            {navigator.share ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  try {
                    await navigator.share({
                      title: `Join "${room.name}" on Richup Ultimate`,
                      text: `Join my game: ${room.name}`,
                      url: inviteLink,
                    });
                  } catch {
                    // user cancelled or share failed
                  }
                }}
              >
                <Share2 className="h-4 w-4" /> Share
              </button>
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-xs text-muted text-center sm:text-left">
          Share the code <span className="font-mono">{room.code}</span> or the link above. Players can join at <span className="font-mono">/room/{room.code}</span>.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="panel p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Users className="h-5 w-5 text-sky" /> Seats
            </h2>
            <span className="chip">{ready ? "Table ready" : "Waiting on ready checks"}</span>
          </div>
          <ul className="space-y-2">
            {Array.from({ length: room.maxPlayers }).map((_, index) => {
              const player = room.players.find((entry) => entry.seat === index);
              if (!player) {
                return (
                  <li key={`empty-${index}`} className="flex items-center gap-3 rounded-xl border border-dashed border-line/80 px-3 py-3 text-sm text-muted">
                    <span className="grid h-9 w-9 place-items-center rounded-lg border border-dashed border-line text-xs">?</span>
                    Open seat
                  </li>
                );
              }
              const isViewer = player.userId === user.id;
              return (
                <li
                  key={player.id}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    isViewer ? "border-mint/30 bg-mint/5" : "border-line bg-ink/60"
                  }`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-panel2 text-lg" aria-hidden="true">
                    {player.avatar}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
                      {player.name}
                      {player.userId === room.hostId && <Crown className="h-3.5 w-3.5 text-gold" aria-label="Host" />}
                      {isViewer && <span className="chip py-0 text-[10px]">You</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {player.isAi ? `AI · ${player.aiDifficulty ?? "medium"}` : player.ready ? "Ready" : "Not ready"}
                    </p>
                  </div>
                  {player.isAi && room.viewerIsHost && (
                    <button
                      type="button"
                      aria-label={`Remove ${player.name}`}
                      className="btn btn-ghost h-8 min-h-0 w-8 p-0"
                      onClick={() => void act("remove-ai", "remove-ai", { memberId: player.id })}
                      disabled={busy === "remove-ai"}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <span
                    className={`flex items-center gap-1 text-[11px] font-bold ${player.ready || player.isAi ? "text-mint" : "text-muted"}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${player.ready || player.isAi ? "bg-mint" : "bg-muted/50"}`} />
                    {player.ready || player.isAi ? "Ready" : "Waiting"}
                  </span>
                </li>
              );
            })}
          </ul>

          {!isMember ? (
            <button
              type="button"
              className="btn btn-primary mt-4 w-full"
              disabled={busy === "join"}
              onClick={async () => {
                setBusy("join");
                try {
                  const data = await api<{ room: RoomView }>("/api/rooms/join", {
                    method: "POST",
                    body: JSON.stringify({ code: room.code }),
                  });
                  setRoom(data.room);
                  toast("Joined the room.", "success");
                } catch (error) {
                  toast(error instanceof Error ? error.message : "Could not join.", "error");
                } finally {
                  setBusy(null);
                }
              }}
            >
              {busy === "join" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Take a seat
            </button>
          ) : (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                className={`btn flex-1 ${viewer?.ready ? "btn-secondary" : "btn-primary"}`}
                onClick={() => void act("ready", "ready")}
                disabled={busy === "ready" || room.status !== "waiting"}
              >
                {busy === "ready" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {viewer?.ready ? "Cancel ready" : "I'm ready"}
              </button>
              {room.viewerIsHost && (
                <button
                  type="button"
                  className="btn btn-gold flex-1"
                  onClick={() => void act("start", "start")}
                  disabled={!canStart || busy === "start"}
                  title={!canStart ? "Need at least 2 players, all ready" : "Start the match"}
                >
                  {busy === "start" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  Start match
                </button>
              )}
            </div>
          )}
          {room.viewerIsHost && !canStart && (
            <p className="mt-2 text-xs text-muted">
              {room.players.length < 2 ? "Add an AI rival or invite a friend to start." : "Every human player must press ready."}
            </p>
          )}
        </section>

        <div className="space-y-4">
          {room.viewerIsHost && (
            <section className="panel p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                  <Bot className="h-5 w-5 text-violet" /> Host controls
                </h2>
                <button
                  type="button"
                  className="btn btn-ghost h-8 min-h-0 px-2 py-1 text-xs"
                  onClick={() => setSettingsOpen((open) => !open)}
                  aria-expanded={settingsOpen}
                >
                  <Settings2 className="h-4 w-4" /> Rules
                </button>
              </div>
              <p className="mt-1 text-sm text-muted">Add AI rivals or tune the house rules before the first roll.</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(["easy", "medium", "hard"] as const).map((difficulty) => (
                  <button
                    key={difficulty}
                    type="button"
                    className="btn btn-secondary px-2 text-xs capitalize"
                    onClick={() => void act("add-ai", "add-ai", { difficulty })}
                    disabled={busy === "add-ai" || room.players.length >= room.maxPlayers || room.status !== "waiting"}
                  >
                    + {difficulty}
                  </button>
                ))}
              </div>

              {settingsOpen && settings && (
                <div className="mt-4 space-y-3 border-t border-line pt-4">
                  <div>
                    <label htmlFor="setting-name" className="label">Room name</label>
                    <input id="setting-name" className="input" value={settings.name} maxLength={60} onChange={(event) => setSettings({ ...settings, name: event.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="setting-mode" className="label">Mode</label>
                      <select id="setting-mode" className="input" value={settings.mode} onChange={(event) => setSettings({ ...settings, mode: event.target.value })}>
                        <option value="classic">Classic</option>
                        <option value="quick">Quick</option>
                        <option value="long">Long</option>
                        <option value="expanded">Expanded</option>
                        <option value="world-chaos">World Chaos</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setting-board" className="label">Board Map</label>
                      <select id="setting-board" className="input" value={settings.boardMap} onChange={(event) => setSettings({ ...settings, boardMap: event.target.value })}>
                        <option value="classic">Classic</option>
                        <option value="world">World Tour</option>
                        <option value="death-valley">Death Valley</option>
                        <option value="lucky-wheel">Lucky Wheel</option>
                        <option value="world-wonders">World Wonders</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setting-size" className="label">Seats</label>
                      <select id="setting-size" className="input" value={settings.maxPlayers} onChange={(event) => setSettings({ ...settings, maxPlayers: Number(event.target.value) })}>
                        {[2, 3, 4, 5, 6, 7, 8].map((count) => (
                          <option key={count} value={count}>{count}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setting-cash" className="label">Starting cash</label>
                      <input id="setting-cash" type="number" min={200} max={20000} step={100} className="input" value={settings.startingMoney} onChange={(event) => setSettings({ ...settings, startingMoney: Number(event.target.value) })} />
                    </div>
                    <div>
                      <label htmlFor="setting-salary" className="label">GO salary</label>
                      <input id="setting-salary" type="number" min={0} max={2000} step={50} className="input" value={settings.goSalary} onChange={(event) => setSettings({ ...settings, goSalary: Number(event.target.value) })} />
                    </div>
                    <div>
                      <label htmlFor="setting-fine" className="label">Jail fine</label>
                      <input id="setting-fine" type="number" min={0} max={500} step={10} className="input" value={settings.jailFine} onChange={(event) => setSettings({ ...settings, jailFine: Number(event.target.value) })} />
                    </div>
                    <div>
                      <label htmlFor="setting-timer" className="label">Turn timer (s)</label>
                      <input id="setting-timer" type="number" min={30} max={600} step={10} className="input" value={settings.turnTimerSeconds} onChange={(event) => setSettings({ ...settings, turnTimerSeconds: Number(event.target.value) })} />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={settings.auctionsEnabled} onChange={(event) => setSettings({ ...settings, auctionsEnabled: event.target.checked })} />
                    Auctions when a purchase is declined
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={settings.isPrivate} onChange={(event) => setSettings({ ...settings, isPrivate: event.target.checked })} />
                    Private room
                  </label>
                  <div className="rounded-xl border border-line bg-ink/50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky">Living World</p>
                    <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">
                      <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={settings.worldEventsEnabled} onChange={(event) => setSettings({ ...settings, worldEventsEnabled: event.target.checked })} />
                      Enable world events
                    </label>
                    <div className="mt-2">
                      <label htmlFor="setting-events" className="label">Event every N global laps</label>
                      <input id="setting-events" type="number" min={2} max={12} className="input" value={settings.eventFrequencyLoops} onChange={(event) => setSettings({ ...settings, eventFrequencyLoops: Number(event.target.value) })} disabled={!settings.worldEventsEnabled} />
                    </div>
                    <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">
                      <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={settings.investmentsEnabled} onChange={(event) => setSettings({ ...settings, investmentsEnabled: event.target.checked })} />
                      Enable investments
                    </label>
                    <div className="rounded-xl border border-line bg-ink/50 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-400">Teams</p>
                      <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">
                        <input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={settings.teamsEnabled} onChange={(event) => setSettings({ ...settings, teamsEnabled: event.target.checked })} />
                        Enable teams (shared money, team victory)
                      </label>
                      <div className="mt-2">
                        <label htmlFor="setting-team-count" className="label">Teams</label>
                        <select id="setting-team-count" className="input" value={settings.teamCount} onChange={(event) => setSettings({ ...settings, teamCount: Number(event.target.value) })} disabled={!settings.teamsEnabled}>
                          <option value="2">2 teams (4v4 max)</option>
                          <option value="3">3 teams</option>
                          <option value="4">4 teams</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  <button type="button" className="btn btn-primary w-full" onClick={() => void saveSettings()} disabled={busy === "settings" || room.status !== "waiting"}>
                    {busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save settings
                  </button>
                </div>
              )}
            </section>
          )}

          <section className="panel p-5">
            <h2 className="text-lg font-bold text-white">House rules</h2>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              {[
                ["Starting cash", `$${room.rules.startingMoney}`],
                ["GO salary", `$${room.rules.goSalary}`],
                ["Rent multiplier", `${room.rules.rentMultiplier}×`],
                ["Jail fine", `$${room.rules.jailFine}`],
                ["Auctions", room.rules.auctionsEnabled ? "On" : "Off"],
                ["Turn timer", `${room.rules.turnTimerSeconds}s`],
                ["World events", room.rules.worldEventsEnabled ? `Every ${room.rules.eventFrequencyLoops} laps` : "Off"],
                ["Investments", room.rules.investmentsEnabled ? "On" : "Off"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-line bg-ink/60 px-2.5 py-2">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">{label}</dt>
                  <dd className="text-sm font-semibold text-white">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted">
              {humans.length} human {humans.length === 1 ? "player" : "players"} · {room.players.length - humans.length} AI ·{" "}
              {room.rules.freeParkingJackpot ? "Free Park pot on" : "Free Park pot off"}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
