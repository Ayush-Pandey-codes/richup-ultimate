import { describe, expect, it } from "vitest";
import { applyAction, createGame, ensureWorld, goSalaryFor, propertyValue, rentFor } from "../src/lib/game/engine";
import { runAiSteps } from "../src/lib/game/ai";
import { tickGame } from "../src/lib/game/tick";
import {
  EVENT_DEFINITIONS,
  RARITY_WEIGHTS,
  addLaps,
  globalModifiers,
  pickEvent,
  redactState,
  spaceModifiers,
  syncWorld,
  type ActiveWorldEvent,
} from "../src/lib/game/world";
import { BOARD } from "../src/lib/game/board";
import type { EngineContext, GameMode, GameRules, GameState } from "../src/lib/game/types";

function seeded(seed = 42): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const ctx = (now = 1_700_000_000_000, seed = 42): EngineContext => ({ now, rng: seeded(seed) });

function game(mode: GameMode = "classic", rules: Partial<GameRules> = {}, players = 2): GameState {
  return createGame(
    {
      id: "00000000-0000-4000-8000-0000000000aa",
      mode,
      rules: { worldEventsEnabled: true, ...rules },
      players: Array.from({ length: players }, (_, index) => ({
        id: `p${index + 1}`,
        name: `Player ${index + 1}`,
        avatar: "🦊",
      })),
    },
    ctx(),
  );
}

function forceEvent(state: GameState, patch: Partial<ActiveWorldEvent> = {}): ActiveWorldEvent {
  const event: ActiveWorldEvent = {
    instanceId: `forced-${state.world.active.length}-${Math.random().toString(36).slice(2, 6)}`,
    eventId: "forced",
    name: "Forced Event",
    category: "economic",
    rarity: "common",
    duration: "temporary",
    icon: "📈",
    description: "test",
    modifiers: [{ target: { kind: "all" }, rent: 1.25 }],
    activatedAtLap: 0,
    expiresAtLap: 5,
    ...patch,
  };
  state.world.active.push(event);
  state.world.history.push({
    instanceId: event.instanceId,
    eventId: event.eventId,
    name: event.name,
    category: event.category,
    rarity: event.rarity,
    icon: event.icon,
    description: event.description,
    activatedAtLap: event.activatedAtLap,
    expiresAtLap: event.expiresAtLap,
    endedAtLap: null,
  });
  return event;
}

describe("Living World scheduling", () => {
  it("warns ahead of time and activates the first event at five global laps", () => {
    const state = game("classic");
    expect(state.world.enabled).toBe(true);
    expect(state.world.nextEventLap).toBe(5);

    state.world.globalLaps = 3;
    syncWorld(state, ctx());
    expect(state.world.pending).not.toBeNull();
    expect(state.world.pending?.reveal.activatesAtLap).toBe(5);
    expect(state.world.active).toHaveLength(0);
    expect(state.world.history).toHaveLength(0);
    expect(state.world.pending?.reveal.districts.length).toBeGreaterThan(0);

    state.world.globalLaps = 5;
    syncWorld(state, ctx());
    expect(state.world.pending).toBeNull();
    expect(state.world.active).toHaveLength(1);
    expect(state.world.eventsTriggered).toBe(1);
    expect(state.world.nextEventLap).toBe(10);
    expect(state.world.active[0].name).not.toBe("Unannounced event");
  });

  it("never activates an event before its warning window", () => {
    const state = game("classic");
    state.world.globalLaps = 1;
    syncWorld(state, ctx());
    expect(state.world.pending).toBeNull();
    expect(state.world.active).toHaveLength(0);
  });

  it("tracks laps independently per player and globally", () => {
    const state = game("classic");
    addLaps(state, state.players[0], 2, ctx());
    addLaps(state, state.players[1], 3, ctx());
    expect(state.players[0].laps).toBe(2);
    expect(state.players[1].laps).toBe(3);
    expect(state.world.globalLaps).toBe(5);
    expect(state.world.active).toHaveLength(1);
    expect(state.world.globalLaps).toBe(state.players.reduce((sum, player) => sum + player.laps, 0));
  });

  it("expires temporary events after their duration and keeps permanent events", () => {
    const state = game("classic");
    forceEvent(state, { name: "Temporary", expiresAtLap: 5 });
    forceEvent(state, { name: "Permanent", duration: "permanent", expiresAtLap: null });
    state.world.globalLaps = 4;
    syncWorld(state, ctx());
    expect(state.world.active).toHaveLength(2);
    state.world.globalLaps = 6;
    syncWorld(state, ctx());
    expect(state.world.active.some((event) => event.name === "Permanent")).toBe(true);
    expect(state.world.active.some((event) => event.name === "Temporary")).toBe(false);
    const ended = state.world.history.find((entry) => entry.name === "Temporary");
    expect(ended?.endedAtLap).toBe(6);
  });

  it("recovers after a restart without duplicating activations", () => {
    const state = game("classic");
    state.world.globalLaps = 5;
    syncWorld(state, ctx());
    const snapshot = JSON.parse(JSON.stringify(state)) as GameState;
    syncWorld(snapshot, ctx());
    syncWorld(snapshot, ctx());
    expect(snapshot.world.active).toHaveLength(1);
    expect(snapshot.world.eventsTriggered).toBe(1);
    expect(snapshot.world.nextEventLap).toBe(10);
    expect(new Set(snapshot.world.history.map((entry) => entry.instanceId)).size).toBe(snapshot.world.history.length);
    expect(() => ensureWorld(snapshot, ctx())).not.toThrow();
  });

  it("does not schedule events when the rule is disabled", () => {
    const state = game("classic", { worldEventsEnabled: false });
    state.world.globalLaps = 30;
    syncWorld(state, ctx());
    expect(state.world.active).toHaveLength(0);
    expect(state.world.pending).toBeNull();
    expect(state.world.history).toHaveLength(0);
  });

  it("redacts the identity of an unannounced event", () => {
    const state = game("classic");
    state.world.globalLaps = 3;
    syncWorld(state, ctx());
    const publicState = redactState(state);
    expect(publicState.world.pending?.event.name).toBe("Unannounced event");
    expect(publicState.world.pending?.event.modifiers).toHaveLength(0);
    expect(publicState.world.pending?.reveal.category).toBe(state.world.pending?.reveal.category);
    expect(publicState.world.pending?.reveal.direction.length).toBeGreaterThan(0);
    // server state is untouched
    expect(state.world.pending?.event.name).not.toBe("Unannounced event");
  });
});

describe("Living World economy", () => {
  it("uses weighted, normalized rarity selection", () => {
    const rng = seeded(7);
    const counts: Record<string, number> = {};
    for (let index = 0; index < 4000; index += 1) {
      const event = pickEvent(rng);
      counts[event.rarity] = (counts[event.rarity] ?? 0) + 1;
    }
    const total = Object.values(RARITY_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
    expect(total).toBe(100);
    expect(counts.common).toBeGreaterThan(counts.uncommon);
    expect(counts.uncommon).toBeGreaterThan(counts.rare);
    expect(counts.rare).toBeGreaterThan(counts.legendary);
    expect(counts.legendary).toBeGreaterThan(counts["world-ending"]);
    expect(counts.common / 4000).toBeGreaterThan(0.4);
    expect(counts.common / 4000).toBeLessThan(0.6);
    for (const rarity of Object.keys(RARITY_WEIGHTS)) expect(counts[rarity] ?? 0).toBeGreaterThan(0);
  });

  it("ships a complete, original definition set across all eight categories", () => {
    const categories = new Set(EVENT_DEFINITIONS.map((event) => event.category));
    expect(categories.size).toBe(8);
    expect(EVENT_DEFINITIONS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(EVENT_DEFINITIONS.map((event) => event.id)).size).toBe(EVENT_DEFINITIONS.length);
    for (const event of EVENT_DEFINITIONS) {
      expect(event.description.length).toBeGreaterThan(20);
      expect(event.modifiers.length).toBeGreaterThan(0);
      if (event.duration !== "permanent") expect(event.loops).toBeGreaterThan(0);
      for (const modifier of event.modifiers) {
        for (const value of [modifier.rent, modifier.value, modifier.buildCost, modifier.salary, modifier.tax]) {
          if (value === undefined) continue;
          expect(value).toBeGreaterThan(0);
          expect(value).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it("stacks modifiers multiplicatively and clamps extreme conflicts", () => {
    const state = game("classic");
    forceEvent(state, { modifiers: [{ target: { kind: "all" }, rent: 1.5 }] });
    const single = spaceModifiers(state, "brown", "property").rent;
    expect(single).toBeCloseTo(1.5, 5);

    forceEvent(state, { modifiers: [{ target: { kind: "all" }, rent: 0.5 }] });
    expect(spaceModifiers(state, "brown", "property").rent).toBeCloseTo(0.75, 5);

    forceEvent(state, { modifiers: [{ target: { kind: "all" }, rent: 2.2 }] });
    forceEvent(state, { modifiers: [{ target: { kind: "all" }, rent: 2.2 }] });
    forceEvent(state, { modifiers: [{ target: { kind: "all" }, rent: 2.2 }] });
    expect(spaceModifiers(state, "brown", "property").rent).toBeLessThanOrEqual(2.4);
    expect(spaceModifiers(state, "brown", "property").rent).toBeGreaterThan(1);
  });

  it("targets only the districts named by the event", () => {
    const state = game("classic");
    forceEvent(state, { modifiers: [{ target: { kind: "group", group: "blue" }, rent: 1.6 }, { target: { kind: "railroad" }, rent: 1.4 }] });
    expect(spaceModifiers(state, "blue", "property").rent).toBeCloseTo(1.6, 5);
    expect(spaceModifiers(state, "brown", "property").rent).toBe(1);
    expect(spaceModifiers(state, undefined, "railroad").rent).toBeCloseTo(1.4, 5);
  });

  it("applies event modifiers to rent, salary, taxes, build cost and valuations", () => {
    const state = game("classic");
    state.properties = state.properties.map((property) => (property.spaceId === 1 ? { ...property, ownerId: "p2" } : property));
    const baseRent = rentFor(state, 1, 7);
    forceEvent(state, { modifiers: [{ target: { kind: "all" }, rent: 2, salary: 1.5, tax: 1.5, value: 1.4, buildCost: 1.5 }] });
    expect(rentFor(state, 1, 7)).toBeGreaterThan(baseRent);
    expect(rentFor(state, 1, 7)).toBe(Math.round(baseRent * 2));
    expect(goSalaryFor(state)).toBe(300);
    expect(propertyValue(state, 1)).toBe(Math.round(60 * 1.4));
    expect(globalModifiers(state).tax).toBe(1.5);
  });

  it("keeps every financial value valid after simulated events", () => {
    const state = game("world-chaos", {}, 4);
    for (let lap = 1; lap <= 40; lap += 1) {
      addLaps(state, state.players[lap % state.players.length], 1, ctx(1_700_000_000_000 + lap * 1000, lap));
      for (const space of BOARD) {
        const rent = rentFor(state, space.id, 7);
        expect(Number.isFinite(rent)).toBe(true);
        expect(rent).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(rent)).toBe(true);
      }
      for (const player of state.players) {
        expect(Number.isFinite(player.money)).toBe(true);
        expect(player.money).toBeGreaterThanOrEqual(0);
      }
      expect(goSalaryFor(state)).toBeGreaterThanOrEqual(0);
      for (const property of state.properties) expect(propertyValue(state, property.spaceId)).toBeGreaterThan(0);
    }
    expect(state.world.eventsTriggered).toBeGreaterThan(5);
    expect(state.world.eventsTriggered).toBeLessThanOrEqual(state.world.history.length);
  });

  it("applies disaster repair bills without allowing negative cash", () => {
    const state = game("classic");
    state.players[0].money = 100;
    state.properties = state.properties.map((property) => (property.spaceId === 1 ? { ...property, ownerId: "p1", houses: 4 } : property));
    forceEvent(state, {
      name: "Test Storm",
      category: "disaster",
      modifiers: [{ target: { kind: "group", group: "brown" }, rent: 0.5 }],
      repair: { perHouse: 40, perHotel: 115 },
    });
    expect(state.players[0].money).toBeGreaterThanOrEqual(0);
  });

  it("supports AI turns while world events are active", () => {
    const state = game("world-chaos", {}, 4);
    state.players = state.players.map((player) => ({ ...player, isAi: true, aiDifficulty: "hard" as const }));
    const played = runAiSteps(state, ctx(1_700_000_500_000, 11), 40);
    expect(played.events.some((event) => event.type === "roll")).toBe(true);
    for (const player of played.players) expect(player.money).toBeGreaterThanOrEqual(0);
    const ticked = tickGame(played, ctx(1_700_001_000_000, 12));
    expect(ticked.phase).not.toBe("AWAITING_TRADE");
  });
});

describe("investments", () => {
  function investingGame(): GameState {
    return game("expanded", { investmentsEnabled: true }, 2);
  }

  it("exposes offers and rejects investments when disabled", () => {
    const classic = game("classic");
    expect(classic.world.offers).toHaveLength(0);
    const result = applyAction(classic, "p1", { type: "invest", offerId: "inv-x" }, ctx());
    expect(result.ok).toBe(false);
  });

  it("deducts cash, resolves at maturity and pays a positive return", () => {
    const state = investingGame();
    expect(state.world.offers.length).toBeGreaterThan(0);
    const offer = state.world.offers[0];
    const before = state.players[0].money;
    const result = applyAction(state, "p1", { type: "invest", offerId: offer.id }, ctx());
    if (!result.ok) throw new Error(result.error);
    expect(result.state.players[0].money).toBe(before - offer.cost);
    expect(result.state.world.investments).toHaveLength(1);

    addLaps(result.state, result.state.players[0], offer.loops + 1, ctx(1_700_000_200_000, 9));
    expect(result.state.world.investments).toHaveLength(0);
    expect(result.state.world.resolved.length).toBeGreaterThanOrEqual(1);
    expect(result.state.world.resolved[0].payout).toBeGreaterThan(0);
    expect(result.state.players[0].money).toBeGreaterThanOrEqual(0);
  });

  it("rejects an investment the player cannot afford", () => {
    const state = investingGame();
    state.players[0].money = 10;
    const offer = state.world.offers[0];
    const result = applyAction(state, "p1", { type: "invest", offerId: offer.id }, ctx());
    expect(result.ok).toBe(false);
  });
});
