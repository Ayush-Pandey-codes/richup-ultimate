"use client";

import { memo, useState, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BOARD, GROUP_COLORS, tileGridPosition, getBoard, spaceAt, isOwnable, groupSpaces } from "@/lib/game/board";
import type { BoardSpace, GameState, PropertyState, ColorGroup } from "@/lib/game/types";

export const PLAYER_COLORS = ["#4ade80", "#38bdf8", "#a78bfa", "#fbbf24", "#fb7185", "#fb923c", "#22d3ee", "#f472b6"];

const SPECIAL_ICON: Record<string, string> = {
  go: "➜",
  chance: "🎴",
  community: "📦",
  tax: "💸",
  railroad: "🚆",
  utility: "⚡",
  jail: "🚔",
  "free-parking": "🅿",
  "go-to-jail": "🚨",
};

function ownerColor(state: GameState, ownerId: string | null): string | null {
  if (!ownerId) return null;
  const index = state.players.findIndex((player) => player.id === ownerId);
  return index >= 0 ? PLAYER_COLORS[index % PLAYER_COLORS.length] : "#94a3b8";
}

const Tile = memo(function Tile({
  space,
  property,
  state,
  selected,
  affected,
  hovered,
  onSelect,
}: {
  space: BoardSpace;
  property: PropertyState | null;
  state: GameState;
  selected: boolean;
  affected: boolean;
  hovered: boolean;
  onSelect: (id: number) => void;
}) {
  const group = space.group ? GROUP_COLORS[space.group] : null;
  const owner = ownerColor(state, property?.ownerId ?? null);
  const ownerName = property?.ownerId ? state.players.find((player) => player.id === property.ownerId)?.name : null;
  const { row, col } = tileGridPosition(space.id);
  const corner = space.id % 10 === 0;
  const label = `${space.name}${property?.ownerId ? `, owned by ${ownerName}` : ""}${
    property?.mortgaged ? ", mortgaged" : ""
  }${property && property.houses > 0 ? `, ${property.houses >= 5 ? "hotel" : `${property.houses} houses`}` : ""}`;

  return (
    <button
      type="button"
      onClick={() => onSelect(space.id)}
      aria-label={affected ? `${label}, affected by an active world event` : label}
      aria-pressed={selected}
      className={`tile ${selected ? "tile-selected" : ""} ${corner ? "bg-panel2" : ""} ${hovered ? "ring-2 ring-gold/60 scale-[1.02] z-10" : ""}`}
      style={{
        gridRow: row,
        gridColumn: col,
        borderColor: owner ?? undefined,
        boxShadow: affected
          ? "inset 0 0 0 1px rgba(56,189,248,0.55)"
          : hovered
          ? "0 0 12px rgba(251,191,36,0.4), 0 0 24px rgba(251,191,36,0.2)"
          : undefined,
      }}
    >
      {group ? (
        <span className="w-full shrink-0 rounded-t-[2px]" style={{ background: group.bg, height: corner ? 6 : 5 }} aria-hidden="true" />
      ) : (
        <span className="w-full shrink-0" style={{ height: corner ? 4 : 2 }} aria-hidden="true" />
      )}
      <span className="flex w-full flex-1 flex-col items-center justify-center gap-[1px] overflow-hidden px-[1px]">
        {space.type !== "property" && space.type !== "railroad" && space.type !== "utility" ? (
          <span aria-hidden="true" style={{ fontSize: corner ? 13 : 10, lineHeight: 1 }}>
            {SPECIAL_ICON[space.type] ?? "•"}
          </span>
        ) : null}
        <span className="tile-name">{corner ? space.name.split(" ")[0] : space.short}</span>
        {space.price ? <span className="tile-price">${space.price}</span> : null}
        {property && property.houses > 0 ? (
          <span className="flex items-center gap-[1px] text-[7px]" aria-hidden="true">
            {property.houses >= 5 ? "🏨" : "🏠".repeat(property.houses)}
          </span>
        ) : null}
      </span>
      <span className="flex w-full items-center justify-center gap-[2px]">
        {property?.mortgaged ? (
          <span className="rounded-sm bg-black/50 px-[2px] text-[6px] font-black text-rose-300" aria-hidden="true">M</span>
        ) : null}
        {owner ? <span className="h-1.5 w-1.5 rounded-full" style={{ background: owner }} aria-hidden="true" /> : null}
      </span>
    </button>
  );
});

export function Dice({ value, rolling = false }: { value: number | null; rolling?: boolean }) {
  const pips: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const active = value && value >= 1 && value <= 6 ? pips[value] : [];
  return (
    <span
      className={`relative grid h-10 w-10 shrink-0 grid-cols-3 grid-rows-3 gap-[2px] rounded-lg border border-slate-300/40 bg-slate-100 p-1.5 shadow-lg ${
        rolling ? "dice-roll" : ""
      }`}
      role="img"
      aria-label={value ? `Die showing ${value}` : "Die not rolled"}
    >
      {Array.from({ length: 9 }).map((_, index) => (
        <span key={index} className={`rounded-full ${active.includes(index) ? "bg-[#0a1220]" : "bg-transparent"}`} />
      ))}
    </span>
  );
}

export default function GameBoard({
  state,
  selected,
  affected = [],
  onSelect,
  optimisticDice,
  hoveredPlayerId,
  onHoverPlayer,
}: {
  state: GameState;
  selected: number | null;
  affected?: number[];
  onSelect: (id: number) => void;
  optimisticDice?: [number, number] | null;
  hoveredPlayerId?: string | null;
  onHoverPlayer?: (playerId: string | null) => void;
}) {
  const affectedSet = new Set(affected);
  const reduceMotion = useReducedMotion();
  const active = state.players[state.currentPlayerIndex];
  const tokens = state.players.filter((player) => !player.bankrupt);
  const [localHoveredPlayerId, setLocalHoveredPlayerId] = useState<string | null>(null);
  const effectiveHoveredPlayerId = hoveredPlayerId ?? localHoveredPlayerId;
  const hoveredProperties = useMemo(() => {
    if (!effectiveHoveredPlayerId) return new Set<number>();
    return new Set(
      state.properties
        .filter((p) => p.ownerId === effectiveHoveredPlayerId)
        .map((p) => p.spaceId)
    );
  }, [state.properties, effectiveHoveredPlayerId]);

  const currentBoard = useMemo(() => getBoard(state.rules.boardMap), [state.rules.boardMap]);

  return (
    <>
      <div className="board-shell relative w-full select-none p-1.5 sm:p-2.5">
        <div className="grid aspect-square w-full grid-cols-11 grid-rows-11 gap-[2px] sm:gap-[3px]">
          {currentBoard.map((space) => (
            <Tile
              key={space.id}
              space={space}
              property={state.properties.find((entry) => entry.spaceId === space.id) ?? null}
              state={state}
              selected={selected === space.id}
              affected={affectedSet.has(space.id)}
              hovered={hoveredProperties.has(space.id)}
              onSelect={onSelect}
            />
          ))}

        <div className="col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-center gap-2 rounded-xl border border-white/5 bg-[#07101d]/80 px-2 py-3 text-center sm:gap-3">
          <div className="flex items-center gap-2">
            <span className="chip border-mint/30 bg-mint/10 py-0.5 text-[9px] text-mint sm:text-[10px]">
              {active ? `${active.avatar} ${active.name}` : "—"}
            </span>
            <span className="chip py-0.5 text-[9px] sm:text-[10px]">Turn {state.turn}</span>
          </div>
          <div className="flex items-center gap-2">
            <Dice value={optimisticDice?.[0] ?? state.dice?.[0] ?? null} rolling={Boolean(optimisticDice ?? state.dice)} />
            <Dice value={optimisticDice?.[1] ?? state.dice?.[1] ?? null} rolling={Boolean(optimisticDice ?? state.dice)} />
          </div>
          <p className="max-w-[85%] text-[9px] font-semibold uppercase tracking-[0.16em] text-muted sm:text-[10px]">
            {state.phase.replaceAll("_", " ").toLowerCase()}
          </p>
          {state.rules.freeParkingJackpot && state.freeParkingPot > 0 ? (
            <p className="chip border-gold/30 bg-gold/10 py-0.5 text-[9px] text-gold sm:text-[10px]">
              Free Park pot ${state.freeParkingPot}
            </p>
          ) : null}
          <p className="hidden text-[10px] text-muted sm:block">
            Round {state.round} · {tokens.length} players in
          </p>
          </div>
      </div>

      <div className="pointer-events-none absolute inset-1.5 sm:inset-2.5" aria-hidden="true">
        {tokens.map((player) => {
          const { row, col } = tileGridPosition(player.position);
          const group = tokens.filter((entry) => entry.position === player.position);
          const index = group.findIndex((entry) => entry.id === player.id);
          const spread = (index - (group.length - 1) / 2) * 3.4;
          const left = ((col - 0.5) / 11) * 100 + spread;
          const top = ((row - 0.5) / 11) * 100 + (group.length > 1 ? (index % 2 === 0 ? -2.2 : 2.2) : 0);
          const isActive = active?.id === player.id;
          const color = PLAYER_COLORS[state.players.findIndex((entry) => entry.id === player.id) % PLAYER_COLORS.length];
          return (
            <motion.div
              key={player.id}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              initial={false}
              animate={{ left: `${left}%`, top: `${top}%` }}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 190, damping: 22 }}
              style={{ zIndex: isActive ? 20 : 10 }}
              onMouseEnter={() => onHoverPlayer?.(player.id)}
              onMouseLeave={() => onHoverPlayer?.(null)}
            >
            <span
              className={`token ${isActive ? "pulse-ring" : ""}`}
              style={{ borderColor: color, boxShadow: isActive ? `0 0 0 2px ${color}55, 0 4px 10px rgba(0,0,0,0.6)` : undefined }}
              title={`${player.name} on ${spaceAt(currentBoard, player.position).name}`}
            >
                {player.avatar}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[10px] text-slate-300" aria-label="Player colors">
      {state.players
        .filter((player) => !player.bankrupt)
        .map((player) => {
          const color = PLAYER_COLORS[state.players.findIndex((entry) => entry.id === player.id) % PLAYER_COLORS.length];
          const isCurrent = active?.id === player.id;
          return (
            <span key={player.id} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-ink/50 border border-line/50" style={{ borderColor: color }}>
              <span className="w-2 h-2 rounded-full" style={{ background: color }} aria-hidden="true" />
              {player.name}
              {isCurrent ? " ●" : ""}
            </span>
          );
        })}
    </div>
  </>
);
}
