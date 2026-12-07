"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  Coins,
  Flag,
  Gavel,
  Handshake,
  Home,
  Loader2,
  MessageCircle,
  Send,
  Skull,
  Trophy,
  UserX,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import GameBoard, { PLAYER_COLORS } from "@/components/game/board";
import { WorldEventOverlay, WorldPanel, affectedSpaceIds } from "@/components/game/world-panel";
import { Modal, SoundToggle } from "@/components/site/ui";
import { useToast } from "@/components/providers";
import { api, formatMoney } from "@/lib/client";
import { playSound } from "@/lib/sound";
import { BOARD, GROUP_COLORS, groupSpaces, isOwnable, spaceAt, getBoard } from "@/lib/game/board";
import { netWorth, rentFor } from "@/lib/game/engine";
import { RARITY_META, CATEGORY_META } from "@/lib/game/world";
import type { AuctionState, ColorGroup, GameAction, GameState, PlayerState, PropertyState, TradeOffer } from "@/lib/game/types";

interface GameResponse {
  state: GameState;
  version: number;
  status: string;
}

interface ChatMessage {
  id: string;
  name: string;
  userId: string | null;
  body: string;
  createdAt: string;
}

const PHASE_LABEL: Record<string, string> = {
  TURN_START: "Turn starting",
  AWAITING_ROLL: "Waiting for a roll",
  RESOLVING_TILE: "Resolving the landing",
  AWAITING_PURCHASE: "Purchase decision",
  AUCTION: "Live auction",
  AWAITING_TRADE: "Trade pending",
  JAIL_DECISION: "Detention decision",
  AWAITING_END_TURN: "Turn management",
  FINISHED: "Match finished",
};

const SOUND_BY_EVENT: Record<string, Parameters<typeof playSound>[0]> = {
  roll: "dice",
  move: "move",
  purchase: "buy",
  rent: "rent",
  auction: "auction",
  victory: "victory",
  trade: "notify",
  bankrupt: "rent",
  build: "buy",
  jail: "notify",
  world: "victory",
  invest: "buy",
};

function playerColor(state: GameState, playerId: string): string {
  const index = state.players.findIndex((player) => player.id === playerId);
  return PLAYER_COLORS[index % PLAYER_COLORS.length] ?? "#94a3b8";
}

function ownedProperties(state: GameState, playerId: string): PropertyState[] {
  return state.properties.filter((property) => property.ownerId === playerId);
}

function ownsGroup(state: GameState, playerId: string, group: string | undefined): boolean {
  if (!group) return false;
  const board = getBoard(state.rules.boardMap);
  return groupSpaces(board, group as ColorGroup).every(
    (space) => state.properties.find((property) => property.spaceId === space.id)?.ownerId === playerId,
  );
}

function tradableProperties(state: GameState, playerId: string): PropertyState[] {
  const board = getBoard(state.rules.boardMap);
  return state.properties.filter((property) => {
    if (property.ownerId !== playerId || property.mortgaged || property.houses > 0) return false;
    const space = spaceAt(board, property.spaceId);
    if (!isOwnable(space)) return false;
    if (space.group) {
      const hasBuildings = groupSpaces(board, space.group).some(
        (entry) => (state.properties.find((item) => item.spaceId === entry.id)?.houses ?? 0) > 0,
      );
      if (hasBuildings) return false;
    }
    return true;
  });
}

export default function GameClient({
  gameId,
  initial,
  initialVersion,
  viewerId,
}: {
  gameId: string;
  initial: GameState;
  initialVersion: number;
  viewerId: string;
}) {
  const toast = useToast();
  const [state, setState] = useState<GameState>(initial);
  const [version, setVersion] = useState(initialVersion);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [tab, setTab] = useState<"feed" | "chat" | "deeds">("feed");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [muted, setMuted] = useState<string[]>([]);
  const [now, setNow] = useState<number | null>(null);
  const [seenEvents, setSeenEvents] = useState<string[]>([]);
  const [worldOpen, setWorldOpen] = useState(false);
  const [optimisticDice, setOptimisticDice] = useState<[number, number] | null>(null);
  const [hoveredPlayerId, setHoveredPlayerId] = useState<string | null>(null);
  const versionRef = useRef(initialVersion);
  const lastEventRef = useRef<string | null>(initial.events.at(-1)?.id ?? null);

  const apply = useCallback((next: GameState, nextVersion: number, fromAction = false) => {
    if (nextVersion < versionRef.current) return;
    const previousId = lastEventRef.current;
    const startIndex = previousId ? next.events.findIndex((event) => event.id === previousId) : -1;
    const fresh = startIndex >= 0 ? next.events.slice(startIndex + 1) : next.events;
    if (fromAction) {
      for (const event of fresh.slice(-3)) {
        const cue = SOUND_BY_EVENT[event.type];
        if (cue) playSound(cue);
      }
    }
    lastEventRef.current = next.events.at(-1)?.id ?? previousId;
    versionRef.current = nextVersion;
    setState(next);
    setVersion(nextVersion);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await api<GameResponse>(`/api/games/${gameId}/state`);
      apply(data.state, data.version, false);
    } catch {
      // transient network errors are retried by the polling loop
    }
  }, [gameId, apply]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") void refresh();
    }, 800);
    return () => clearInterval(timer);
  }, [refresh]);

  const loadChat = useCallback(async () => {
    try {
      const data = await api<{ messages: ChatMessage[] }>(`/api/games/${gameId}/chat`);
      setMessages(data.messages);
    } catch {
      // chat is best-effort
    }
  }, [gameId]);

  useEffect(() => {
    void loadChat();
    const timer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") void loadChat();
    }, 5000);
    return () => clearInterval(timer);
  }, [loadChat]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`richup:seen-events:${gameId}`);
      if (raw) setSeenEvents(JSON.parse(raw) as string[]);
    } catch {
      setSeenEvents([]);
    }
  }, [gameId]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  // Send disconnect action when user closes tab/navigates away
  useEffect(() => {
    const handleBeforeUnload = async () => {
      if (state.phase === "FINISHED") return;
      try {
        // Use sendBeacon for reliability on unload
        const body = JSON.stringify({ action: { type: "disconnect" } });
        navigator.sendBeacon(`/api/games/${gameId}/action`, body);
      } catch {
        // ignore
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [gameId, state.phase]);

  const send = useCallback(
    async (action: GameAction) => {
      setBusy(true);
      if (action.type === "roll") {
        // Optimistic dice: show random dice immediately
        setOptimisticDice([Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1]);
      }
      try {
        const data = await api<GameResponse>(`/api/games/${gameId}/action`, {
          method: "POST",
          body: JSON.stringify({ action }),
        });
        apply(data.state, data.version, true);
        setOptimisticDice(null);
      } catch (error) {
        toast(error instanceof Error ? error.message : "That action was rejected.", "error");
        void refresh();
        setOptimisticDice(null);
      } finally {
        setBusy(false);
      }
    },
    [gameId, apply, refresh, toast],
  );

  const active = state.players[state.currentPlayerIndex];
  const me = state.players.find((player) => player.id === viewerId);
  const isMyTurn = active?.id === viewerId;
  const auction = state.auction;
  const trade = state.trade;
  const board = getBoard(state.rules.boardMap);
  const canManage =
    isMyTurn && !auction && !trade && ["AWAITING_ROLL", "AWAITING_END_TURN", "JAIL_DECISION"].includes(state.phase);
  const pendingSpace = state.pendingPurchase !== null ? spaceAt(board, state.pendingPurchase) : null;
  const selectedSpace = selected !== null ? spaceAt(board, selected) : null;
  const selectedProperty = selected !== null ? state.properties.find((property) => property.spaceId === selected) : undefined;
  const myDeeds = me ? ownedProperties(state, me.id) : [];
  const unseenEvents = state.world.history.filter((entry) => !seenEvents.includes(entry.instanceId));
  const highlights = affectedSpaceIds(state);

  function dismissEvents() {
    const next = [...new Set([...seenEvents, ...unseenEvents.map((entry) => entry.instanceId)])];
    setSeenEvents(next);
    try {
      localStorage.setItem(`richup:seen-events:${gameId}`, JSON.stringify(next));
    } catch {
      // storage is best effort
    }
  }
  const isWinner = state.winnerId === viewerId;

  const standings = useMemo(() => {
    return [...state.players].sort((a, b) => {
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      return netWorth(state, b) - netWorth(state, a);
    });
  }, [state]);

  async function sendChat(body: string) {
    const trimmed = body.trim().slice(0, 280);
    if (!trimmed) return;
    setChatInput("");
    try {
      await api(`/api/games/${gameId}/chat`, { method: "POST", body: JSON.stringify({ body: trimmed }) });
      await loadChat();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Message could not be sent.", "error");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip border-mint/30 bg-mint/10 text-mint">{state.mode} mode</span>
          <span className="chip">Round {state.round}</span>
          <span className="chip">Turn {state.turn}</span>
          <span className="chip">{PHASE_LABEL[state.phase] ?? state.phase}</span>
          <span className="chip font-mono text-xs">v{version}</span>
          {state.world.enabled ? (
            <button type="button" onClick={() => setWorldOpen(true)} className="chip border-sky/40 bg-sky/10 text-sky">
              🌍 {state.world.active.length} active · {state.world.history.length} events
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <SoundToggle />
          <Link href="/play" className="btn btn-secondary h-9 min-h-0 px-3 py-1.5 text-xs">
            Leave table
          </Link>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="min-w-0 space-y-3">
          <section aria-label="Players" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {state.players.map((player) => {
              const properties = ownedProperties(state, player.id).length;
              const isActive = active?.id === player.id;
              return (
                <article
                  key={player.id}
                  className={`relative overflow-hidden rounded-xl border px-2.5 py-2 ${
                    player.bankrupt
                      ? "border-line/60 bg-ink/40 opacity-60"
                      : isActive
                        ? "border-mint/50 bg-mint/[0.06]"
                        : "border-line bg-panel/70"
                  }`}
                  onMouseEnter={() => setHoveredPlayerId(player.id)}
                  onMouseLeave={() => setHoveredPlayerId(null)}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-base"
                      style={{ borderColor: playerColor(state, player.id) }}
                      aria-hidden="true"
                    >
                      {player.avatar}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        <span
                          className="inline-block w-2 h-2 rounded-full mr-1.5"
                          style={{ background: playerColor(state, player.id) }}
                          aria-hidden="true"
                        />
                        {player.name}
                        {player.id === viewerId ? <span className="ml-1 text-[9px] text-mint">you</span> : null}
                      </p>
                      <p className="truncate text-[11px] font-semibold text-mint">{formatMoney(player.money)}</p>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted">
                    <span>{properties} deeds</span>
                    <span className="flex items-center gap-1">
                      {player.inJail ? "🚔" : null}
                      {player.bankrupt ? <Skull className="h-3 w-3 text-coral" aria-label="Bankrupt" /> : null}
                      {player.jailCards > 0 ? <span title="Release cards">🔑{player.jailCards}</span> : null}
                    </span>
                  </div>
                  {isActive && state.phase !== "FINISHED" ? (
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-panel2" aria-hidden="true">
                      <div
                        className="h-full rounded-full bg-mint transition-all"
                        style={{
                          width: `${Math.max(
                            4,
                            Math.min(
                              100,
                              (((state.turnDeadline - (now ?? state.turnDeadline)) / 1000) /
                                state.rules.turnTimerSeconds) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  ) : null}
                </article>
              );
            })}
          </section>

          <GameBoard
            state={state}
            selected={selected}
            affected={highlights}
            onSelect={setSelected}
            optimisticDice={optimisticDice}
            onHoverPlayer={setHoveredPlayerId}
          />

          <section className="panel sticky bottom-2 z-30 p-4 shadow-2xl xl:static" aria-live="polite">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Table action</h2>
              {isMyTurn && state.phase !== "FINISHED" ? (
                <span className="chip border-mint/40 bg-mint/10 text-mint">Your turn</span>
              ) : (
                <span className="chip">{active ? `${active.avatar} ${active.name}` : "—"}</span>
              )}
            </div>

            {state.phase === "FINISHED" ? (
              <div className="rounded-xl border border-gold/30 bg-gold/5 p-4">
                <p className="flex items-center gap-2 text-lg font-black text-gold">
                  <Trophy className="h-5 w-5" />
                  {state.players.find((player) => player.id === state.winnerId)?.name ?? "No winner"} takes the crown
                </p>
                <ol className="mt-3 space-y-1 text-sm text-slate-300">
                  {standings.map((player, index) => (
                    <li key={player.id} className="flex items-center justify-between gap-2">
                      <span>
                        {index + 1}. {player.avatar} {player.name} {player.bankrupt ? "· bankrupt" : ""}
                      </span>
                      <span className="font-mono text-mint">{formatMoney(player.money)}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <Link href="/play" className="btn btn-primary flex-1">
                    Play again
                  </Link>
                  <Link href="/leaderboard" className="btn btn-secondary flex-1">
                    Leaderboard
                  </Link>
                </div>
              </div>
            ) : auction ? (
              <AuctionPanel
                key={`${auction.spaceId}-${auction.currentBid}-${auction.passed.length}`}
                state={state}
                auction={auction}
                viewerId={viewerId}
                now={now}
                busy={busy}
                onAction={send}
              />
            ) : trade ? (
              <TradeCard
                state={state}
                trade={trade}
                viewerId={viewerId}
                busy={busy}
                onRespond={(accept) => void send({ type: "trade-respond", accept })}
                onCancel={() => void send({ type: "trade-cancel" })}
              />
            ) : pendingSpace && state.pendingPurchase !== null && isMyTurn ? (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {pendingSpace.group ? (
                    <span className="chip" style={{ borderColor: GROUP_COLORS[pendingSpace.group].bg }}>
                      {GROUP_COLORS[pendingSpace.group].label}
                    </span>
                  ) : null}
                  <span className="chip">{pendingSpace.type}</span>
                  <span className="chip">{formatMoney(pendingSpace.price ?? 0)}</span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-white">{pendingSpace.name} is available</h3>
                <p className="text-sm text-muted">
                  Buy it now for {formatMoney(pendingSpace.price ?? 0)} or send it to auction. You hold{" "}
                  {formatMoney(me?.money ?? 0)}.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    className="btn btn-primary flex-1"
                    disabled={busy || (me?.money ?? 0) < (pendingSpace.price ?? 0)}
                    onClick={() => void send({ type: "buy" })}
                  >
                    <Home className="h-4 w-4" /> Buy for {formatMoney(pendingSpace.price ?? 0)}
                  </button>
                  <button type="button" className="btn btn-secondary flex-1" disabled={busy} onClick={() => void send({ type: "decline" })}>
                    <Gavel className="h-4 w-4" /> {state.rules.auctionsEnabled ? "Decline → auction" : "Decline"}
                  </button>
                </div>
              </div>
            ) : isMyTurn ? (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip border-mint/30 text-mint">{formatMoney(me?.money ?? 0)} cash</span>
                  <span className="chip">{ownedProperties(state, viewerId).length} deeds</span>
                  <span className="chip">{PHASE_LABEL[state.phase]}</span>
                </div>

                {state.pendingCard ? (
                  <div className="pop-in mt-3 rounded-xl border border-sky/30 bg-sky/5 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky">
                      {state.pendingCard.deck === "chance" ? "Chance" : "Community"}
                    </p>
                    <p className="text-sm font-bold text-white">{state.pendingCard.title}</p>
                    <p className="text-xs text-slate-300">{state.pendingCard.text}</p>
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  {me?.inJail && (state.phase === "JAIL_DECISION" || state.phase === "AWAITING_ROLL") ? (
                    <>
                      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void send({ type: "roll" })}>
                        🎲 Roll for doubles
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy || (me?.money ?? 0) < state.rules.jailFine || state.phase !== "JAIL_DECISION"}
                        onClick={() => void send({ type: "jail-pay" })}
                      >
                        Pay {formatMoney(state.rules.jailFine)}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy || (me?.jailCards ?? 0) < 1 || state.phase !== "JAIL_DECISION"}
                        onClick={() => void send({ type: "jail-card" })}
                      >
                        Use release card ({me?.jailCards ?? 0})
                      </button>
                    </>
                  ) : state.phase === "AWAITING_ROLL" ? (
                    <button type="button" className="btn btn-primary flex-1 text-base sm:flex-none sm:px-8" disabled={busy} onClick={() => void send({ type: "roll" })}>
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "🎲"} {state.rollAgain ? "Roll again" : "Roll dice"}
                    </button>
                  ) : state.phase === "AWAITING_END_TURN" ? (
                    <button type="button" className="btn btn-primary flex-1 sm:flex-none sm:px-8" disabled={busy} onClick={() => void send({ type: "end-turn" })}>
                      <ArrowRight className="h-4 w-4" /> End turn
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!canManage || busy || Boolean(state.trade)}
                    onClick={() => setTradeOpen(true)}
                  >
                    <Handshake className="h-4 w-4" /> Trade
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setTab("deeds")}>
                    <Home className="h-4 w-4" /> Manage deeds
                  </button>
                </div>
                {state.rollAgain && state.phase === "AWAITING_ROLL" ? (
                  <p className="mt-2 text-xs text-gold">You rolled doubles — roll again after settling your moves.</p>
                ) : null}
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-ink text-xl" aria-hidden="true">
                  {active?.avatar ?? "⏳"}
                </span>
                <div>
                  <p className="text-sm font-bold text-white">
                    Waiting for {active?.name ?? "the table"} {active?.isAi ? "(AI thinking)" : ""}
                  </p>
                  <p className="text-xs text-muted">
                    {PHASE_LABEL[state.phase] ?? state.phase}
                    {active?.inJail ? " · in Detention" : ""}
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-3 xl:sticky xl:top-20">
          <div className="panel flex min-h-[420px] flex-col overflow-hidden">
            <div className="flex border-b border-line" role="tablist" aria-label="Match panels">
              {(
                [
                  ["feed", "Activity", Activity],
                  ["chat", "Chat", MessageCircle],
                  ["deeds", "My deeds", Home],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-bold transition ${
                    tab === key ? "border-b-2 border-mint text-white" : "text-muted hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>

            <div className="scroll-thin max-h-[360px] min-h-[280px] flex-1 overflow-y-auto p-3">
              {tab === "feed" ? (
                <ol className="space-y-2" aria-label="Activity feed">
                  {[...state.events].reverse().map((event) => {
                    const player = event.playerId ? state.players.find((p) => p.id === event.playerId) : null;
                    const pColor = player ? playerColor(state, player.id) : "#94a3b8";
                    return (
                      <li key={event.id} className="flex gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-300 odd:bg-white/[0.02]">
                        {player ? (
                          <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ background: pColor }} aria-hidden="true" title={player.name} />
                        ) : (
                          <span className="mt-0.5 shrink-0 text-[10px] text-muted">
                            {event.type === "victory" ? "🏆" : event.type === "rent" ? "💸" : event.type === "auction" ? "🔨" : "•"}
                          </span>
                        )}
                        <span>
                          {event.message}
                          {event.amount && !event.message.includes("$") ? <span className="ml-1 font-mono text-mint">{formatMoney(event.amount)}</span> : null}
                        </span>
                      </li>
                    );
                  })}
                  {state.events.length === 0 ? <li className="text-xs text-muted">No events yet.</li> : null}
                </ol>
              ) : tab === "chat" ? (
                <div className="flex h-full flex-col gap-2">
                  <ul className="flex-1 space-y-2" aria-live="polite">
                    {messages.map((message) => {
                      const isMuted = message.userId ? muted.includes(message.userId) : false;
                      if (isMuted) return null;
                      return (
                        <li key={message.id} className={`rounded-lg px-2 py-1.5 text-xs ${message.userId === viewerId ? "bg-mint/10" : "bg-white/[0.03]"}`}>
                          <p className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white">{message.name}</span>
                            <span className="text-[9px] text-muted">
                              {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </p>
                          <p className="break-words text-slate-300">{message.body}</p>
                        </li>
                      );
                    })}
                    {messages.filter((message) => !(message.userId && muted.includes(message.userId))).length === 0 ? (
                      <li className="text-xs text-muted">Say hello to the table — keep it friendly.</li>
                    ) : null}
                  </ul>
                  <div className="border-t border-line pt-2">
                    <div className="mb-1.5 flex flex-wrap gap-1">
                      {["😂", "🔥", "👏", "😮", "🎲", "💸"].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="rounded-md px-1.5 py-0.5 text-sm hover:bg-panel2"
                          aria-label={`Send ${emoji}`}
                          onClick={() => void sendChat(emoji)}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                    <form
                      className="flex gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void sendChat(chatInput);
                      }}
                    >
                      <label htmlFor="chat-input" className="sr-only">Chat message</label>
                      <input
                        id="chat-input"
                        className="input h-9 min-h-0 px-2 py-1 text-xs"
                        placeholder="Message the table…"
                        maxLength={280}
                        value={chatInput}
                        onChange={(event) => setChatInput(event.target.value)}
                      />
                      <button type="submit" className="btn btn-primary h-9 min-h-0 w-9 shrink-0 p-0" aria-label="Send message" disabled={!chatInput.trim()}>
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {state.players
                        .filter((player) => player.id !== viewerId)
                        .map((player) => (
                          <span key={player.id} className="inline-flex items-center gap-0.5 rounded-md border border-line px-1.5 py-0.5 text-[10px] text-muted">
                            {player.avatar} {player.name}
                            <button
                              type="button"
                              aria-label={muted.includes(player.id) ? `Unmute ${player.name}` : `Mute ${player.name}`}
                              className="ml-0.5 hover:text-white"
                              onClick={() =>
                                setMuted((current) =>
                                  current.includes(player.id) ? current.filter((id) => id !== player.id) : [...current, player.id],
                                )
                              }
                            >
                              {muted.includes(player.id) ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              aria-label={`Report ${player.name}`}
                              className="hover:text-coral"
                              onClick={() => setReportTarget(player.name)}
                            >
                              <Flag className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                    </div>
                  </div>
                </div>
              ) : (
                <DeedsPanel
                  state={state}
                  deeds={myDeeds}
                  canManage={canManage}
                  busy={busy}
                  onSelect={setSelected}
                  onAction={send}
                />
              )}
            </div>
          </div>

          <WorldPanel
            state={state}
            viewerId={viewerId}
            canInvest={canManage}
            busy={busy}
            onInvest={(offerId) => void send({ type: "invest", offerId })}
          />

          <section className="panel p-4">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Table economy</h2>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-line bg-ink/60 px-2 py-1.5">
                <dt className="text-[9px] uppercase tracking-wide text-muted">Start cash</dt>
                <dd className="font-semibold text-white">{formatMoney(state.rules.startingMoney)}</dd>
              </div>
              <div className="rounded-lg border border-line bg-ink/60 px-2 py-1.5">
                <dt className="text-[9px] uppercase tracking-wide text-muted">GO salary</dt>
                <dd className="font-semibold text-white">{formatMoney(state.rules.goSalary)}</dd>
              </div>
              <div className="rounded-lg border border-line bg-ink/60 px-2 py-1.5">
                <dt className="text-[9px] uppercase tracking-wide text-muted">Free Park pot</dt>
                <dd className="font-semibold text-gold">{formatMoney(state.freeParkingPot)}</dd>
              </div>
              <div className="rounded-lg border border-line bg-ink/60 px-2 py-1.5">
                <dt className="text-[9px] uppercase tracking-wide text-muted">Auctions</dt>
                <dd className="font-semibold text-white">{state.rules.auctionsEnabled ? "Enabled" : "Off"}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <Modal open={selected !== null && Boolean(selectedSpace)} onClose={() => setSelected(null)} title={selectedSpace?.name ?? "Space"}>
        {selectedSpace ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {selectedSpace.group ? (
                <span className="chip" style={{ background: `${GROUP_COLORS[selectedSpace.group].bg}33`, borderColor: GROUP_COLORS[selectedSpace.group].bg }}>
                  {GROUP_COLORS[selectedSpace.group].label} group
                </span>
              ) : null}
              <span className="chip capitalize">{selectedSpace.type.replaceAll("-", " ")}</span>
              {selectedSpace.price ? <span className="chip">Price {formatMoney(selectedSpace.price)}</span> : null}
              {selectedProperty?.mortgaged ? <span className="chip border-coral/40 text-coral">Mortgaged</span> : null}
              {selectedProperty?.houses ? (
                <span className="chip border-mint/30 text-mint">{selectedProperty.houses >= 5 ? "Hotel" : `${selectedProperty.houses} houses`}</span>
              ) : null}
            </div>

            <p className="text-sm text-slate-300">
              {selectedProperty?.ownerId
                ? `Owned by ${state.players.find((player) => player.id === selectedProperty.ownerId)?.name ?? "a player"}. Current rent: ${formatMoney(rentFor(state, selectedSpace.id, 7))} on a 7 roll.`
                : selectedSpace.price
                  ? "Unowned — land on it, buy it, or fight for it in an auction."
                  : "Special space. No owner."}
            </p>

            {selectedSpace.rent ? (
              <div className="overflow-hidden rounded-xl border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="bg-panel2 text-[9px] uppercase tracking-wide text-muted">
                    <tr>
                      <th scope="col" className="px-2 py-1.5">Ownership</th>
                      <th scope="col" className="px-2 py-1.5 text-right">Rent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["Base", selectedSpace.rent[0]],
                      [`Full ${selectedSpace.group ? GROUP_COLORS[selectedSpace.group].label : ""} group`, (selectedSpace.rent[0] ?? 0) * 2],
                      ["1 house", selectedSpace.rent[1]],
                      ["2 houses", selectedSpace.rent[2]],
                      ["3 houses", selectedSpace.rent[3]],
                      ["4 houses", selectedSpace.rent[4]],
                      ["Hotel", selectedSpace.rent[5]],
                    ].map(([label, value]) => (
                      <tr key={String(label)} className="border-t border-line/60">
                        <td className="px-2 py-1.5 text-slate-300">{label}</td>
                        <td className="px-2 py-1.5 text-right font-mono text-mint">{formatMoney(Number(value ?? 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {selectedProperty?.ownerId === viewerId && selectedSpace.type === "property" ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canManage || busy}
                  onClick={() => void send({ type: "build", spaceId: selectedSpace.id })}
                >
                  Build {formatMoney(selectedSpace.houseCost ?? 0)}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!canManage || busy || !selectedProperty?.houses}
                  onClick={() => void send({ type: "sell-house", spaceId: selectedSpace.id })}
                >
                  Sell house (+{formatMoney(Math.floor((selectedSpace.houseCost ?? 0) / 2))})
                </button>
              </div>
            ) : null}
            {selectedProperty?.ownerId === viewerId ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!canManage || busy || selectedProperty.mortgaged}
                  onClick={() => void send({ type: "mortgage", spaceId: selectedSpace.id })}
                >
                  Mortgage (+{formatMoney(Math.floor((selectedSpace.price ?? 0) / 2))})
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!canManage || busy || !selectedProperty.mortgaged}
                  onClick={() => void send({ type: "unmortgage", spaceId: selectedSpace.id })}
                >
                  Lift ({formatMoney(Math.ceil((selectedSpace.price ?? 0) * 0.55))})
                </button>
              </div>
            ) : null}
            {!canManage ? <p className="text-xs text-muted">Deed management is available on your turn while no auction or trade is pending.</p> : null}
          </div>
        ) : null}
      </Modal>

      <TradeModal
        open={tradeOpen}
        state={state}
        viewerId={viewerId}
        busy={busy}
        onClose={() => setTradeOpen(false)}
        onSubmit={(payload) => {
          void send({ type: "trade-offer", ...payload });
          setTradeOpen(false);
        }}
      />

      {unseenEvents.length > 0 && unseenEvents[0] ? (
        <WorldEventOverlay state={state} entries={unseenEvents} onDismiss={dismissEvents} />
      ) : null}

      <Modal open={worldOpen} onClose={() => setWorldOpen(false)} title="World events" size="lg">
        <div className="space-y-2">
          <p className="text-sm text-muted">
            {state.world.enabled
              ? `Global lap clock: ${state.world.globalLaps}. The next world event is scheduled at lap ${state.world.nextEventLap}.`
              : "World events are disabled in this match."}
          </p>
          {[...state.world.history].reverse().map((entry) => {
            const rarity = RARITY_META[entry.rarity];
            const live = state.world.active.some((event) => event.instanceId === entry.instanceId);
            return (
              <article key={entry.instanceId} className="rounded-xl border p-3" style={{ borderColor: rarity.ring }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-white">{entry.icon} {entry.name}</p>
                  <span className="chip" style={{ color: rarity.color, borderColor: rarity.ring }}>{rarity.label}</span>
                </div>
                <p className="text-[11px] text-muted">
                  {CATEGORY_META[entry.category].label} · activated lap {entry.activatedAtLap}
                  {live ? " · active" : entry.endedAtLap ? ` · ended lap ${entry.endedAtLap}` : ""}
                </p>
                <p className="mt-1 text-xs text-slate-300">{entry.description}</p>
              </article>
            );
          })}
          {state.world.history.length === 0 ? <p className="text-sm text-muted">No world events yet.</p> : null}
        </div>
      </Modal>

      <Modal open={reportTarget !== null} onClose={() => setReportTarget(null)} title={`Report ${reportTarget ?? "player"}`} size="sm">
        <ReportForm
          playerName={reportTarget ?? ""}
          gameId={gameId}
          onDone={() => setReportTarget(null)}
        />
      </Modal>
    </div>
  );
}

function AuctionPanel({
  state,
  auction,
  viewerId,
  now,
  busy,
  onAction,
}: {
  state: GameState;
  auction: AuctionState;
  viewerId: string;
  now: number | null;
  busy: boolean;
  onAction: (action: GameAction) => Promise<void>;
}) {
  const board = getBoard(state.rules.boardMap);
  const space = spaceAt(board, auction.spaceId);
  const minimum = Math.max(auction.startingBid, auction.currentBid + 10);
  const [bid, setBid] = useState(minimum);
  const passed = auction.passed.includes(viewerId);
  const leading = auction.currentBidderId === viewerId;
  const eligible = !passed && !leading && (state.players.find((player) => player.id === viewerId)?.money ?? 0) >= minimum;
  const seconds = now === null ? null : Math.max(0, Math.ceil((auction.deadline - now) / 1000));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip border-gold/40 bg-gold/10 text-gold">
          <Gavel className="h-3 w-3" /> Auction live
        </span>
        <span className="chip">{seconds === null ? "timer" : `${seconds}s left`}</span>
        <span className="chip">Bid {formatMoney(auction.currentBid || auction.startingBid)}</span>
      </div>
      <h3 className="mt-2 text-lg font-bold text-white">{space.name}</h3>
      <p className="text-sm text-muted">
        {auction.currentBidderId
          ? `${state.players.find((player) => player.id === auction.currentBidderId)?.name ?? "A player"} leads at ${formatMoney(auction.currentBid)}.`
          : `No bids yet. Minimum opening bid ${formatMoney(auction.startingBid)}.`}
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
        {state.players.map((player) => (
          <li
            key={player.id}
            className={`chip ${auction.passed.includes(player.id) ? "opacity-50" : ""} ${
              auction.currentBidderId === player.id ? "border-gold/50 text-gold" : ""
            }`}
          >
            {player.avatar} {player.name}
            {auction.passed.includes(player.id) ? " · out" : auction.currentBidderId === player.id ? " · top" : ""}
          </li>
        ))}
      </ul>

      {passed ? (
        <p className="mt-3 text-sm text-muted">You passed on this auction. Waiting for the table.</p>
      ) : leading ? (
        <p className="mt-3 text-sm text-mint">You hold the highest bid. Rivals can outbid or pass.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="bid-amount" className="sr-only">Bid amount</label>
          <input
            id="bid-amount"
            className="input"
            type="number"
            min={minimum}
            step={10}
            value={bid}
            onChange={(event) => setBid(Number(event.target.value))}
            aria-label="Bid amount"
          />
          <button
            type="button"
            className="btn btn-gold shrink-0"
            disabled={busy || !eligible || bid < minimum}
            onClick={() => void onAction({ type: "auction-bid", amount: bid })}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />} Bid {formatMoney(bid)}
          </button>
          <button type="button" className="btn btn-secondary shrink-0" disabled={busy} onClick={() => void onAction({ type: "auction-bid", amount: null })}>
            Pass
          </button>
        </div>
      )}
    </div>
  );
}

function TradeCard({
  state,
  trade,
  viewerId,
  busy,
  onRespond,
  onCancel,
}: {
  state: GameState;
  trade: TradeOffer;
  viewerId: string;
  busy: boolean;
  onRespond: (accept: boolean) => void;
  onCancel: () => void;
}) {
  const board = getBoard(state.rules.boardMap);
  const from = state.players.find((player) => player.id === trade.fromId);
  const to = state.players.find((player) => player.id === trade.toId);
  const isRecipient = trade.toId === viewerId;
  const isSender = trade.fromId === viewerId;
  const describe = (cash: number, properties: number[]) => (
    <ul className="space-y-0.5 text-xs text-slate-300">
      {cash > 0 ? <li className="font-semibold text-mint">{formatMoney(cash)} cash</li> : null}
      {properties.map((spaceId) => (
        <li key={spaceId}>{spaceAt(board, spaceId).name}</li>
      ))}
      {cash === 0 && properties.length === 0 ? <li className="text-muted">Nothing</li> : null}
    </ul>
  );

  return (
    <div>
      <span className="chip border-violet/40 bg-violet/10 text-violet">
        <Handshake className="h-3 w-3" /> Trade offer
      </span>
      <h3 className="mt-2 text-lg font-bold text-white">
        {from?.name} → {to?.name}
      </h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-ink/60 p-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">They offer</p>
          {describe(trade.offerCash, trade.offerProperties)}
        </div>
        <div className="rounded-lg border border-line bg-ink/60 p-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">They request</p>
          {describe(trade.requestCash, trade.requestProperties)}
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {isRecipient ? (
          <>
            <button type="button" className="btn btn-primary flex-1" disabled={busy} onClick={() => onRespond(true)}>
              <Check className="h-4 w-4" /> Accept trade
            </button>
            <button type="button" className="btn btn-secondary flex-1" disabled={busy} onClick={() => onRespond(false)}>
              <X className="h-4 w-4" /> Reject
            </button>
          </>
        ) : isSender ? (
          <button type="button" className="btn btn-secondary flex-1" disabled={busy} onClick={onCancel}>
            Cancel offer
          </button>
        ) : (
          <p className="text-xs text-muted">Waiting for {to?.name} to answer.</p>
        )}
      </div>
    </div>
  );
}

function DeedsPanel({
  state,
  deeds,
  canManage,
  busy,
  onSelect,
  onAction,
}: {
  state: GameState;
  deeds: PropertyState[];
  canManage: boolean;
  busy: boolean;
  onSelect: (id: number) => void;
  onAction: (action: GameAction) => Promise<void>;
}) {
  const board = getBoard(state.rules.boardMap);
  if (deeds.length === 0) {
    return <p className="text-xs text-muted">You do not own any deeds yet. Land on an unowned space and buy it.</p>;
  }
  return (
    <ul className="space-y-1.5">
      {deeds.map((property) => {
        const space = spaceAt(board, property.spaceId);
        const group = space.group ? GROUP_COLORS[space.group] : null;
        const ownerColor = playerColor(state, property.ownerId ?? "");
        return (
          <li key={property.spaceId} className="rounded-lg border border-line bg-ink/60 p-2" style={{ borderColor: ownerColor }}>
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => onSelect(space.id)} className="flex min-w-0 items-center gap-1.5 text-left">
                <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: group?.bg ?? "#64748b" }} aria-hidden="true" />
                <span className="truncate text-xs font-semibold text-white">{space.short}</span>
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: ownerColor }} aria-hidden="true" title="Your property" />
              </button>
              <span className="shrink-0 text-[10px] text-muted">
                {property.mortgaged ? "Mortgaged" : property.houses >= 5 ? "Hotel" : property.houses ? `${property.houses}🏠` : "Vacant"}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {space.type === "property" ? (
                <button
                  type="button"
                  className="btn btn-secondary h-7 min-h-0 px-2 py-0 text-[10px]"
                  disabled={!canManage || busy || property.houses >= state.rules.maxHouses}
                  onClick={() => void onAction({ type: "build", spaceId: space.id })}
                >
                  Build
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-secondary h-7 min-h-0 px-2 py-0 text-[10px]"
                disabled={!canManage || busy || property.mortgaged}
                onClick={() => void onAction({ type: "mortgage", spaceId: space.id })}
              >
                Mortgage
              </button>
              <button
                type="button"
                className="btn btn-secondary h-7 min-h-0 px-2 py-0 text-[10px]"
                disabled={!canManage || busy || !property.mortgaged}
                onClick={() => void onAction({ type: "unmortgage", spaceId: space.id })}
              >
                Lift
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TradeModal({
  open,
  state,
  viewerId,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  state: GameState;
  viewerId: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: { toId: string; offerCash: number; requestCash: number; offerProperties: number[]; requestProperties: number[] }) => void;
}) {
  const board = getBoard(state.rules.boardMap);
  const opponents = state.players.filter((player) => player.id !== viewerId && !player.bankrupt);
  const [toId, setToId] = useState(opponents[0]?.id ?? "");
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [offerProperties, setOfferProperties] = useState<number[]>([]);
  const [requestProperties, setRequestProperties] = useState<number[]>([]);
  const me = state.players.find((player) => player.id === viewerId);
  const target = state.players.find((player) => player.id === toId);
  const mine = tradableProperties(state, viewerId);
  const theirs = toId ? tradableProperties(state, toId) : [];
  const nothingSelected = offerCash === 0 && requestCash === 0 && offerProperties.length === 0 && requestProperties.length === 0;

  return (
    <Modal open={open} onClose={onClose} title="Propose a trade" size="lg">
      <div className="space-y-4">
        <div>
          <label htmlFor="trade-target" className="label">Trade with</label>
          <select id="trade-target" className="input" value={toId} onChange={(event) => { setToId(event.target.value); setRequestProperties([]); }}>
            {opponents.map((player) => (
              <option key={player.id} value={player.id}>
                {player.avatar} {player.name} · {formatMoney(player.money)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-ink/60 p-3">
            <p className="text-xs font-bold text-white">You offer ({formatMoney(me?.money ?? 0)} available)</p>
            <label htmlFor="offer-cash" className="label mt-2">Cash</label>
            <input id="offer-cash" type="number" min={0} max={me?.money ?? 0} step={10} className="input" value={offerCash} onChange={(event) => setOfferCash(Math.max(0, Number(event.target.value)))} />
            <p className="label mt-2">Deeds</p>
            <ul className="scroll-thin max-h-40 space-y-1 overflow-y-auto">
              {mine.length === 0 ? <li className="text-xs text-muted">No tradable deeds (sell buildings and lift mortgages first).</li> : null}
                    {mine.map((property) => (
                <li key={property.spaceId}>
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-emerald-400"
                      checked={offerProperties.includes(property.spaceId)}
                      onChange={(event) =>
                        setOfferProperties((current) =>
                          event.target.checked ? [...current, property.spaceId] : current.filter((id) => id !== property.spaceId),
                        )
                      }
                    />
                    {spaceAt(board, property.spaceId).name}
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-line bg-ink/60 p-3">
            <p className="text-xs font-bold text-white">{target?.name ?? "Rival"} gives ({formatMoney(target?.money ?? 0)} available)</p>
            <label htmlFor="request-cash" className="label mt-2">Cash</label>
            <input id="request-cash" type="number" min={0} max={target?.money ?? 0} step={10} className="input" value={requestCash} onChange={(event) => setRequestCash(Math.max(0, Number(event.target.value)))} />
            <p className="label mt-2">Deeds</p>
            <ul className="scroll-thin max-h-40 space-y-1 overflow-y-auto">
              {theirs.length === 0 ? <li className="text-xs text-muted">No tradable deeds on that side.</li> : null}
                    {theirs.map((property) => (
                <li key={property.spaceId}>
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-emerald-400"
                      checked={requestProperties.includes(property.spaceId)}
                      onChange={(event) =>
                        setRequestProperties((current) =>
                          event.target.checked ? [...current, property.spaceId] : current.filter((id) => id !== property.spaceId),
                        )
                      }
                    />
                    {spaceAt(board, property.spaceId).name}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-xs text-muted">Offers expire after 60 seconds. Mortgaged deeds and colour groups with buildings cannot be traded.</p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost flex-1" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn-primary flex-1"
            disabled={busy || !toId || nothingSelected}
            onClick={() => onSubmit({ toId, offerCash, requestCash, offerProperties, requestProperties })}
          >
            <Handshake className="h-4 w-4" /> Send offer
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ReportForm({ playerName, gameId, onDone }: { playerName: string; gameId: string; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <p className="text-sm text-muted">Reports are reviewed for abusive chat or unsporting behaviour. This is recorded server-side.</p>
      <label htmlFor="report-reason" className="label mt-3">What happened?</label>
      <textarea
        id="report-reason"
        className="input min-h-24"
        maxLength={280}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Describe the issue"
      />
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-ghost flex-1" onClick={onDone}>Cancel</button>
        <button
          type="button"
          className="btn btn-danger flex-1"
          disabled={reason.trim().length < 3 || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api("/api/report", { method: "POST", body: JSON.stringify({ reportedName: playerName, gameId, reason }) });
              toast("Report submitted. Thank you.", "success");
              onDone();
            } catch (error) {
              toast(error instanceof Error ? error.message : "Could not submit the report.", "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          <UserX className="h-4 w-4" /> Submit report
        </button>
      </div>
    </>
  );
}
