import Link from "next/link";
import { Globe2, Info, Sparkles, Timer } from "lucide-react";
import {
  CATEGORY_META,
  EVENT_DEFINITIONS,
  RARITY_META,
  RARITY_WEIGHTS,
  type EventCategory,
} from "@/lib/game/world";

export const dynamic = "force-static";
export const metadata = { title: "Living World — Richup Ultimate" };

const CATEGORY_ORDER: EventCategory[] = [
  "economic",
  "property",
  "disaster",
  "transport",
  "political",
  "technology",
  "trade",
  "special",
];

function percent(value: number): string {
  return `${value >= 1 ? "+" : ""}${Math.round((value - 1) * 100)}%`;
}

function scopeLabel(target: { kind: string; group?: string }): string {
  if (target.kind === "all") return "Whole board";
  if (target.kind === "railroad") return "Rail network";
  if (target.kind === "utility") return "Utility grid";
  return String(target.group ?? "").replace(/^./, (letter) => letter.toUpperCase());
}

export default function WorldPage() {
  const rarityCounts = EVENT_DEFINITIONS.reduce<Record<string, number>>((acc, event) => {
    acc[event.rarity] = (acc[event.rarity] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="flex flex-col gap-8 pb-8">
      <header className="panel relative overflow-hidden p-6 sm:p-9">
        <div className="hero-grid pointer-events-none absolute inset-0 -z-10 opacity-30" aria-hidden="true" />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky">Signature system</p>
        <h1 className="mt-1 flex items-center gap-2 text-3xl font-black text-white sm:text-4xl">
          <Globe2 className="h-8 w-8 text-sky" /> The Living World
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
          Every completed board loop by any player advances a shared global clock. Every five global laps
          (configurable, three in World Chaos), the world enters a new era: a forecast reveals the category,
          likely districts and direction two laps ahead, then the event activates for every player at once.
          Rents, valuations, salaries, taxes and construction costs are recalculated deterministically.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {[
            { icon: Timer, title: "Forecast first", body: "Category, districts and direction are revealed before activation. The name stays secret." },
            { icon: Sparkles, title: "Stacked, clamped, fair", body: "Modifiers multiply together and clamp to safe ranges so no event can force a result." },
            { icon: Info, title: "Fully transparent", body: "Active events, durations and district indices are visible to every player in the match." },
          ].map((item) => (
            <div key={item.title} className="panel-soft p-3">
              <p className="flex items-center gap-2 text-sm font-bold text-white">
                <item.icon className="h-4 w-4 text-sky" /> {item.title}
              </p>
              <p className="mt-1 text-xs text-muted">{item.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 text-[11px]">
          {(Object.keys(RARITY_WEIGHTS) as (keyof typeof RARITY_WEIGHTS)[]).map((rarity) => (
            <span key={rarity} className="chip" style={{ color: RARITY_META[rarity].color, borderColor: RARITY_META[rarity].ring }}>
              {RARITY_META[rarity].label} · {RARITY_WEIGHTS[rarity]}% · {rarityCounts[rarity] ?? 0} events
            </span>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/play" className="btn btn-primary">Play a match</Link>
          <Link href="/how-to-play" className="btn btn-secondary">Read the rules</Link>
        </div>
      </header>

      {CATEGORY_ORDER.map((category) => {
        const events = EVENT_DEFINITIONS.filter((event) => event.category === category);
        return (
          <section key={category} aria-labelledby={`cat-${category}`}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={`cat-${category}`} className="text-xl font-bold text-white">
                {CATEGORY_META[category].icon} {CATEGORY_META[category].label}
              </h2>
              <span className="chip">{events.length} events</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {events.map((event) => {
                const rarity = RARITY_META[event.rarity];
                return (
                  <article key={event.id} className="panel flex flex-col p-4" style={{ borderColor: rarity.ring }}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex items-center gap-2 font-bold text-white">
                        <span className="text-lg" aria-hidden="true">{event.icon}</span> {event.name}
                      </p>
                      <span className="chip shrink-0 text-[9px]" style={{ color: rarity.color, borderColor: rarity.ring }}>
                        {rarity.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs italic text-muted">{event.blurb}</p>
                    <p className="mt-2 flex-1 text-sm leading-snug text-slate-300">{event.description}</p>
                    <ul className="mt-2 space-y-0.5 text-[11px] text-muted">
                      {event.modifiers.map((modifier, index) => {
                        const parts: string[] = [];
                        if (modifier.rent !== undefined) parts.push(`rent ${percent(modifier.rent)}`);
                        if (modifier.value !== undefined) parts.push(`value ${percent(modifier.value)}`);
                        if (modifier.buildCost !== undefined) parts.push(`build ${percent(modifier.buildCost)}`);
                        if (modifier.salary !== undefined) parts.push(`salary ${percent(modifier.salary)}`);
                        if (modifier.tax !== undefined) parts.push(`tax ${percent(modifier.tax)}`);
                        return (
                          <li key={index}>
                            {scopeLabel(modifier.target)}: {parts.join(", ")}
                          </li>
                        );
                      })}
                      {event.repair ? (
                        <li>
                          Repairs: ${event.repair.perHouse}/house · ${event.repair.perHotel}/hotel
                        </li>
                      ) : null}
                    </ul>
                    <p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      {event.duration === "permanent" ? "Permanent" : `${event.duration} · ${event.loops} laps`}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className="panel p-5">
        <h2 className="text-lg font-bold text-white">Fairness rules</h2>
        <ul className="mt-2 space-y-2 text-sm text-slate-300">
          <li>· Events are global. No event targets a single player, and every player receives identical forecasts and effects.</li>
          <li>· Rent multipliers clamp to 0.5×–2.4×, valuations 0.6×–1.8×, build costs 0.5×–1.8×, salaries 1×–2.2× and taxes 0.4×–2×.</li>
          <li>· Disasters never destroy ownership or development levels; they apply a one-off repair bill and a temporary income effect.</li>
          <li>· Permanent events are limited to a handful of legendary and world-ending definitions, and are disclosed when they activate.</li>
          <li>· Hosts can disable world events or change their frequency in a private room; Classic defaults to five-lap eras.</li>
        </ul>
      </section>
    </div>
  );
}
