"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, Coins, Globe2, Info, ShieldAlert, Sparkles, Timer } from "lucide-react";
import { Modal } from "@/components/site/ui";
import { formatMoney } from "@/lib/client";
import { BOARD, spaceAt } from "@/lib/game/board";
import {
  CATEGORY_META,
  RARITY_META,
  districtLabel,
  eventFrequency,
  type ActiveWorldEvent,
  type InvestmentOffer,
  type WorldHistoryEntry,
} from "@/lib/game/world";
import type { ColorGroup, GameState } from "@/lib/game/types";

/** Board spaces touched by at least one active world event. */
export function affectedSpaceIds(state: GameState): number[] {
  const ids = new Set<number>();
  for (const event of state.world.active) {
    for (const modifier of event.modifiers) {
      for (const space of BOARD) {
        if (modifier.target.kind === "all") ids.add(space.id);
        else if (modifier.target.kind === "group" && space.group === modifier.target.group) ids.add(space.id);
        else if (modifier.target.kind === "railroad" && space.type === "railroad") ids.add(space.id);
        else if (modifier.target.kind === "utility" && space.type === "utility") ids.add(space.id);
      }
    }
  }
  return [...ids];
}

const DISTRICTS: { key: ColorGroup; label: string }[] = [
  { key: "brown", label: "Brown" },
  { key: "sky", label: "Sky" },
  { key: "pink", label: "Pink" },
  { key: "orange", label: "Orange" },
  { key: "red", label: "Red" },
  { key: "yellow", label: "Yellow" },
  { key: "green", label: "Green" },
  { key: "blue", label: "Blue" },
];

function modifierSummary(event: ActiveWorldEvent): string[] {
  const lines: string[] = [];
  const percent = (value: number) => `${value >= 1 ? "+" : ""}${Math.round((value - 1) * 100)}%`;
  for (const modifier of event.modifiers) {
    const scope =
      modifier.target.kind === "all"
        ? "Board"
        : modifier.target.kind === "group"
          ? districtLabel(modifier.target.group)
          : modifier.target.kind === "railroad"
            ? "Rails"
            : "Utilities";
    const parts: string[] = [];
    if (modifier.rent !== undefined) parts.push(`rent ${percent(modifier.rent)}`);
    if (modifier.value !== undefined) parts.push(`value ${percent(modifier.value)}`);
    if (modifier.buildCost !== undefined) parts.push(`build ${percent(modifier.buildCost)}`);
    if (modifier.salary !== undefined) parts.push(`salary ${percent(modifier.salary)}`);
    if (modifier.tax !== undefined) parts.push(`tax ${percent(modifier.tax)}`);
    lines.push(`${scope}: ${parts.join(", ")}`);
  }
  if (event.repair) lines.push(`Repairs: ${formatMoney(event.repair.perHouse)}/house, ${formatMoney(event.repair.perHotel)}/hotel`);
  return lines;
}

export function WorldPanel({
  state,
  viewerId,
  canInvest,
  busy,
  onInvest,
}: {
  state: GameState;
  viewerId: string;
  canInvest: boolean;
  busy: boolean;
  onInvest: (offerId: string) => void;
}) {
  const [tab, setTab] = useState<"active" | "market" | "history">("active");
  const world = state.world;
  if (!world.enabled) {
    return (
      <section className="panel p-4">
        <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
          <Globe2 className="h-3.5 w-3.5" /> Living world
        </h2>
        <p className="mt-2 text-xs text-muted">World events are disabled in this room. The classic rule set is in effect.</p>
      </section>
    );
  }

  const pending = world.pending;
  const myInvestments = world.investments.filter((investment) => investment.playerId === viewerId);

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
          <Globe2 className="h-3.5 w-3.5 text-sky" /> Living world
        </h2>
        <span className="chip py-0 text-[10px]">
          {world.globalLaps} laps · next era in {Math.max(0, world.nextEventLap - world.globalLaps)}
        </span>
      </div>

      {pending ? (
        <div className="border-b border-gold/25 bg-gold/5 px-4 py-2.5">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-gold">
            <Timer className="h-3 w-3" /> Forecast · activates in {Math.max(0, pending.reveal.activatesAtLap - world.globalLaps)} laps
          </p>
          <p className="mt-1 text-sm font-semibold text-white">
            {CATEGORY_META[pending.reveal.category].icon} {CATEGORY_META[pending.reveal.category].label} event expected
          </p>
          <p className="text-xs text-slate-300">{pending.reveal.direction}</p>
          <p className="mt-0.5 text-[11px] text-muted">Likely districts: {pending.reveal.districts.join(" · ")}</p>
        </div>
      ) : null}

      <div className="flex border-b border-line" role="tablist" aria-label="World panels">
        {(
          [
            ["active", `Active (${world.active.length})`],
            ["market", "Economy"],
            ["history", "History"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex-1 px-2 py-2 text-[11px] font-bold transition ${
              tab === key ? "border-b-2 border-sky text-white" : "text-muted hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="scroll-thin max-h-64 overflow-y-auto p-3">
        {tab === "active" ? (
          world.active.length === 0 ? (
            <p className="text-xs text-muted">
              No active world events. The next era begins when the table completes {eventFrequency(state.rules)} more global laps
              {pending ? " — a forecast is already available." : "."}
            </p>
          ) : (
            <ul className="space-y-2">
              {world.active.map((event) => {
                const rarity = RARITY_META[event.rarity];
                return (
                  <li key={event.instanceId} className="rounded-lg border p-2" style={{ borderColor: rarity.ring }}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <span aria-hidden="true">{event.icon}</span> {event.name}
                      </p>
                      <span className="chip shrink-0 py-0 text-[9px]" style={{ color: rarity.color, borderColor: rarity.ring }}>
                        {rarity.label}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-300">{event.description}</p>
                    <ul className="mt-1 space-y-0.5 text-[10px] text-muted">
                      {modifierSummary(event).map((line) => (
                        <li key={line}>· {line}</li>
                      ))}
                    </ul>
                    <p className="mt-1 text-[10px] font-semibold text-muted">
                      {event.expiresAtLap === null
                        ? "Permanent · lasts the rest of the match"
                        : `${Math.max(0, event.expiresAtLap - world.globalLaps)} laps remaining`}
                    </p>
                  </li>
                );
              })}
            </ul>
          )
        ) : tab === "market" ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {DISTRICTS.map((district) => {
                const modifiers = state.world.active.flatMap((event) =>
                  event.modifiers.filter((modifier) => modifier.target.kind === "group" && modifier.target.group === district.key).map((modifier) => modifier.rent ?? 1),
                );
                const index = Math.round(modifiers.reduce((value, multiplier) => value * multiplier, 1) * 100);
                return (
                  <div key={district.key} className="flex items-center justify-between rounded-md border border-line bg-ink/60 px-2 py-1 text-[10px]">
                    <span className="text-muted">{district.label}</span>
                    <span className={index > 100 ? "font-bold text-mint" : index < 100 ? "font-bold text-coral" : "font-bold text-slate-200"}>
                      {index}
                    </span>
                  </div>
                );
              })}
              {(["railroad", "utility"] as const).map((type) => {
                const modifiers = state.world.active.flatMap((event) =>
                  event.modifiers.filter((modifier) => modifier.target.kind === type).map((modifier) => modifier.rent ?? 1),
                );
                const index = Math.round(modifiers.reduce((value, multiplier) => value * multiplier, 1) * 100);
                return (
                  <div key={type} className="flex items-center justify-between rounded-md border border-line bg-ink/60 px-2 py-1 text-[10px]">
                    <span className="text-muted">{type === "railroad" ? "Rails" : "Utilities"}</span>
                    <span className={index > 100 ? "font-bold text-mint" : index < 100 ? "font-bold text-coral" : "font-bold text-slate-200"}>{index}</span>
                  </div>
                );
              })}
            </div>
            <p className="flex items-start gap-1.5 text-[10px] text-muted">
              <Info className="mt-0.5 h-3 w-3 shrink-0" /> Index 100 = base rents. Every multiplier comes from active events, stacked
              multiplicatively and clamped for fairness.
            </p>

            {state.rules.investmentsEnabled ? (
              <div className="border-t border-line pt-2">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  <Coins className="h-3 w-3" /> Investment offers
                </p>
                {state.world.offers.length === 0 ? (
                  <p className="mt-1 text-[11px] text-muted">No offers right now — new projects appear every era.</p>
                ) : (
                  <ul className="mt-1 space-y-1.5">
                    {state.world.offers.map((offer: InvestmentOffer) => (
                      <li key={offer.id} className="rounded-md border border-line bg-ink/60 p-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <p className="truncate text-[11px] font-semibold text-white">{offer.name}</p>
                          <span className="chip py-0 text-[9px] capitalize">{offer.risk} risk</span>
                        </div>
                        <p className="text-[10px] text-muted">
                          {formatMoney(offer.cost)} · {offer.loops} laps · target ×{offer.baseReturn}
                        </p>
                        <button
                          type="button"
                          className="btn btn-secondary mt-1 h-7 min-h-0 w-full px-2 py-0 text-[10px]"
                          disabled={!canInvest || busy}
                          onClick={() => onInvest(offer.id)}
                        >
                          <ArrowUpRight className="h-3 w-3" /> Invest
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {myInvestments.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {myInvestments.map((investment) => (
                      <li key={investment.id} className="flex items-center justify-between text-[10px] text-slate-300">
                        <span className="truncate">{investment.name}</span>
                        <span className="shrink-0 text-muted">matures in {Math.max(0, investment.resolveAtLap - state.world.globalLaps)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {state.world.resolved.filter((entry) => entry.playerId === viewerId).slice(-2).map((entry) => (
                  <p key={entry.id} className={`mt-1 text-[10px] ${entry.profit >= 0 ? "text-mint" : "text-coral"}`}>
                    {entry.name} paid {formatMoney(entry.payout)} ({entry.profit >= 0 ? "+" : ""}
                    {formatMoney(entry.profit)})
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        ) : world.history.length === 0 ? (
          <p className="text-xs text-muted">No world events have activated yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {[...world.history].reverse().map((entry: WorldHistoryEntry) => {
              const rarity = RARITY_META[entry.rarity];
              const live = world.active.some((event) => event.instanceId === entry.instanceId);
              return (
                <li key={entry.instanceId} className="rounded-md border border-line bg-ink/50 px-2 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[11px] font-semibold text-white">
                      {entry.icon} {entry.name}
                    </p>
                    <span className="shrink-0 text-[9px] font-bold" style={{ color: rarity.color }}>
                      {live ? "ACTIVE" : "ENDED"}
                    </span>
                  </div>
                  <p className="text-[10px] text-muted">
                    {CATEGORY_META[entry.category].label} · lap {entry.activatedAtLap}
                    {entry.endedAtLap ? ` → ${entry.endedAtLap}` : entry.expiresAtLap ? ` → ${entry.expiresAtLap}` : " → end of match"}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export function WorldEventOverlay({
  state,
  entries,
  onDismiss,
}: {
  state: GameState;
  entries: WorldHistoryEntry[];
  onDismiss: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const entry = entries[0];
  if (!entry) return null;
  const rarity = RARITY_META[entry.rarity];
  const definition = state.world.history.find((item) => item.instanceId === entry.instanceId) ?? entry;
  const modifiers = state.world.active.find((event) => event.instanceId === entry.instanceId)?.modifiers ?? [];

  return (
    <Modal open onClose={onDismiss} title="World event" size="md">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25 }}
        className="space-y-3"
      >
        <div className="relative overflow-hidden rounded-xl border p-4" style={{ borderColor: rarity.ring, background: `radial-gradient(120% 120% at 20% 0%, ${rarity.ring} 0%, rgba(8,15,27,0.2) 60%)` }}>
          <div className="hero-grid pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" />
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em]" style={{ color: rarity.color }}>
            {CATEGORY_META[definition.category].icon} {CATEGORY_META[definition.category].label} · {rarity.label}
          </p>
          <p className="mt-2 text-3xl" aria-hidden="true">{definition.icon}</p>
          <h3 className="mt-1 text-2xl font-black text-white">{definition.name}</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-200">{definition.description}</p>
        </div>
        <div className="rounded-xl border border-line bg-ink/60 p-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Effect on the board</p>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-200">
            {modifiers.length === 0 ? <li>Effects are being applied to the live economy.</li> : null}
            {modifiers.map((modifier, index) => {
              const scope =
                modifier.target.kind === "all"
                  ? "Whole board"
                  : modifier.target.kind === "group"
                    ? districtLabel(modifier.target.group)
                    : modifier.target.kind === "railroad"
                      ? "Rail network"
                      : "Utility grid";
              const parts: string[] = [];
              const percent = (value: number) => `${value >= 1 ? "+" : ""}${Math.round((value - 1) * 100)}%`;
              if (modifier.rent !== undefined) parts.push(`rent ${percent(modifier.rent)}`);
              if (modifier.value !== undefined) parts.push(`value ${percent(modifier.value)}`);
              if (modifier.buildCost !== undefined) parts.push(`build ${percent(modifier.buildCost)}`);
              if (modifier.salary !== undefined) parts.push(`salary ${percent(modifier.salary)}`);
              if (modifier.tax !== undefined) parts.push(`tax ${percent(modifier.tax)}`);
              return (
                <li key={`${entry.instanceId}-${index}`} className="flex items-start gap-1.5">
                  <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-gold" />
                  <span>
                    <span className="font-semibold">{scope}</span> — {parts.join(", ")}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[10px] text-muted">
            {definition.expiresAtLap === null
              ? "Permanent: active for the rest of the match."
              : `Active until the table completes lap ${definition.expiresAtLap}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary flex-1" onClick={onDismiss}>
            Continue playing
          </button>
          {entries.length > 1 ? (
            <button type="button" className="btn btn-secondary" onClick={onDismiss}>
              <ShieldAlert className="h-4 w-4" /> {entries.length - 1} more
            </button>
          ) : null}
        </div>
        <p className="flex items-start gap-1.5 text-[10px] text-muted">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> World events are global: every player sees the same forecast and the
          same effects. Gameplay continues on the server while this panel is open.
        </p>
      </motion.div>
    </Modal>
  );
}
