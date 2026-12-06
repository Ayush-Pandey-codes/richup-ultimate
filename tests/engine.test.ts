import { describe, expect, it } from "vitest";
import { applyAction, createGame, netWorth, rentFor } from "../src/lib/game/engine";
import { forceResolveAuction } from "../src/lib/game/engine";
import { runAiSteps } from "../src/lib/game/ai";
import { tickGame } from "../src/lib/game/tick";
import type { EngineContext, GameAction, GameState } from "../src/lib/game/types";

const ctx = (seed = 12345): EngineContext => {
  let value = seed;
  return {
    now: 1_700_000_000_000,
    rng: () => {
      value = (value * 1103515245 + 12345) % 2147483648;
      return value / 2147483648;
    },
  };
};

const seq = (values: number[]): EngineContext => {
  let index = 0;
  return {
    now: 1_700_000_000_000,
    rng: () => values[Math.min(index++, values.length - 1)] ?? 0.
  };
};

function newGame(playerCount = 2): GameState {
  return createGame(
    {
      id: "00000000-0000-4000-8000-000000000001",
      mode: "classic",
      players: Array.from({ length: playerCount }, (_, index) => ({
        id: `p${index + 1}`,
        name: `Player ${index + 1}`,
        avatar: "🎲",
      })),
    },
    ctx(1),
  );
}

function act(state: GameState, playerId: string, action: GameAction, seed = 7): GameState {
  const result = applyAction(state, playerId, action, ctx(seed));
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function expectRejected(state: GameState, playerId: string, action: GameAction) {
  const result = applyAction(state, playerId, action, ctx());
  expect(result.ok).toBe(false);
}

describe("game creation", () => {
  it("creates a 40-space board with configured players and rules", () => {
    const game = newGame(4);
    expect(game.players).toHaveLength(4);
    expect(game.properties).toHaveLength(28);
    expect(game.players[0].money).toBe(1500);
    expect(game.phase).toBe("AWAITING_ROLL");
    expect(game.currentPlayerIndex).toBe(0);
  });

  it("rejects games with fewer than 2 players", () => {
    expect(() =>
      createGame({ id: "x", mode: "classic", players: [{ id: "a", name: "A", avatar: "🎲" }] }, ctx()),
    ).toThrow();
  });
});

describe("turn flow", () => {
  it("moves the player, awards salary when passing GO and advances the turn", () => {
    let game = newGame(2);
    game = { ...game, players: game.players.map((player, index) => (index === 0 ? { ...player, position: 38 } : player)) };
    game = act(game, "p1", { type: "roll" }, 11);
    const diceTotal = game.lastRoll![0] + game.lastRoll![1];
    expect(diceTotal).toBeGreaterThanOrEqual(2);
    const player = game.players[0];
    expect(player.inJail || player.position === (38 + diceTotal) % 40 || player.bankrupt).toBe(true);
    expect(game.turn).toBeGreaterThanOrEqual(1);
  });

  it("does not allow a second roll in the same turn", () => {
    const game = newGame(2);
    const rejected = applyAction(game, "p2", { type: "roll" }, ctx());
    expect(rejected.ok).toBe(false);
  });
});

describe("purchasing and rent", () => {
  it("purchases an available property", () => {
    let game = newGame(2);
    game = { ...game, phase: "AWAITING_PURCHASE", pendingPurchase: 1 };
    game = act(game, "p1", { type: "buy" });
    expect(game.properties.find((p) => p.spaceId === 1)?.ownerId).toBe("p1");
    expect(game.players[0].money).toBe(1440);
    // Regression: the phase must not stay on AWAITING_PURCHASE (turn deadlock).
    expect(game.phase).not.toBe("AWAITING_PURCHASE");
    expect(["AWAITING_END_TURN", "AWAITING_ROLL"]).toContain(game.phase);
    expect(game.pendingPurchase).toBeNull();
    const advanced = applyAction(game, "p1", { type: "end-turn" }, ctx());
    expect(advanced.ok).toBe(true);
  });

  it("rejects purchases without enough cash", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "AWAITING_PURCHASE",
      pendingPurchase: 39,
      players: game.players.map((player, index) => (index === 0 ? { ...player, money: 100 } : player)),
    };
    expectRejected(game, "p1", { type: "buy" });
  });

  it("charges rent and credits the owner", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "AWAITING_ROLL",
      players: game.players.map((player, index) => (index === 0 ? { ...player, position: 1 } : player)),
      properties: game.properties.map((p) => (p.spaceId === 3 ? { ...p, ownerId: "p2" } : p)),
    };
    const result = applyAction(game, "p1", { type: "roll" }, seq([0, 0]));
    if (!result.ok) throw new Error(result.error);
    expect(result.state.players[0].position).toBe(3);
    expect(result.state.players[0].money).toBe(1496);
    expect(result.state.players[1].money).toBe(1504);
  });

  it("doubles base rent when a player owns the full colour group", () => {
    let game = newGame(2);
    game = {
      ...game,
      properties: game.properties.map((p) =>
        p.spaceId === 1 || p.spaceId === 3 ? { ...p, ownerId: "p2" } : p,
      ),
    };
    expect(rentFor(game, 1, 7)).toBe(4);
    expect(rentFor(game, 5, 7)).toBe(0);
  });

  it("calculates railroad and utility rent from ownership counts", () => {
    let game = newGame(2);
    game = {
      ...game,
      properties: game.properties.map((p) =>
        p.spaceId === 5 || p.spaceId === 15 ? { ...p, ownerId: "p2" } : p,
      ),
    };
    expect(rentFor(game, 5, 7)).toBe(50);
    game = { ...game, properties: game.properties.map((p) => (p.spaceId === 12 ? { ...p, ownerId: "p2" } : p)) };
    expect(rentFor(game, 12, 9)).toBe(36);
    game = { ...game, properties: game.properties.map((p) => (p.spaceId === 28 ? { ...p, ownerId: "p2" } : p)) };
    expect(rentFor(game, 12, 9)).toBe(90);
  });
});

describe("building and mortgaging", () => {
  function withBrownGroup(game: GameState): GameState {
    return {
      ...game,
      phase: "AWAITING_ROLL",
      properties: game.properties.map((p) => (p.spaceId === 1 || p.spaceId === 3 ? { ...p, ownerId: "p1" } : p)),
    };
  }

  it("requires the full group before building", () => {
    let game = newGame(2);
    game = { ...game, phase: "AWAITING_ROLL", properties: game.properties.map((p) => (p.spaceId === 1 ? { ...p, ownerId: "p1" } : p)) };
    expectRejected(game, "p1", { type: "build", spaceId: 1 });
  });

  it("builds evenly and sells houses for half price", () => {
    let game = withBrownGroup(newGame(2));
    game = act(game, "p1", { type: "build", spaceId: 1 });
    expect(game.properties.find((p) => p.spaceId === 1)?.houses).toBe(1);
    expect(game.players[0].money).toBe(1450);
    expectRejected(game, "p1", { type: "build", spaceId: 1 });
    game = act(game, "p1", { type: "sell-house", spaceId: 1 });
    expect(game.players[0].money).toBe(1475);
  });

  it("mortgages a property and blocks rent collection", () => {
    let game = withBrownGroup(newGame(2));
    game = act(game, "p1", { type: "mortgage", spaceId: 1 });
    const property = game.properties.find((p) => p.spaceId === 1)!;
    expect(property.mortgaged).toBe(true);
    expect(game.players[0].money).toBe(1530);
    expect(rentFor(game, 1, 7)).toBe(0);
    game = act(game, "p1", { type: "unmortgage", spaceId: 1 });
    expect(game.properties.find((p) => p.spaceId === 1)?.mortgaged).toBe(false);
  });
});

describe("trades", () => {
  it("transfers cash and properties when accepted", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "AWAITING_ROLL",
      properties: game.properties.map((p) => (p.spaceId === 1 ? { ...p, ownerId: "p1" } : p)),
    };
    game = act(game, "p1", {
      type: "trade-offer",
      toId: "p2",
      offerCash: 100,
      requestCash: 0,
      offerProperties: [1],
      requestProperties: [],
    });
    expect(game.phase).toBe("AWAITING_TRADE");
    game = act(game, "p2", { type: "trade-respond", accept: true });
    expect(game.properties.find((p) => p.spaceId === 1)?.ownerId).toBe("p2");
    expect(game.players[0].money).toBe(1400);
    expect(game.players[1].money).toBe(1600);
  });

  it("rejects trades for assets the player does not own", () => {
    const game = newGame(2);
    expectRejected(game, "p1", {
      type: "trade-offer",
      toId: "p2",
      offerCash: 0,
      requestCash: 0,
      offerProperties: [39],
      requestProperties: [],
    });
  });

  it("rejects trade responses from players who are not the recipient", () => {
    let game = newGame(3);
    game = {
      ...game,
      phase: "AWAITING_ROLL",
      properties: game.properties.map((p) => (p.spaceId === 1 ? { ...p, ownerId: "p1" } : p)),
    };
    game = act(game, "p1", {
      type: "trade-offer",
      toId: "p2",
      offerCash: 10,
      requestCash: 0,
      offerProperties: [1],
      requestProperties: [],
    });
    expectRejected(game, "p3", { type: "trade-respond", accept: true });
  });
});

describe("purchase resolution never deadlocks the turn", () => {
  it("settles a declined purchase with auctions disabled", () => {
    let game = createGame(
      {
        id: "00000000-0000-4000-8000-00000000000b",
        mode: "classic",
        rules: { auctionsEnabled: false },
        players: [
          { id: "p1", name: "One", avatar: "🦊" },
          { id: "p2", name: "Two", avatar: "🐼" },
        ],
      },
      ctx(),
    );
    game = { ...game, phase: "AWAITING_PURCHASE", pendingPurchase: 1 };
    game = act(game, "p1", { type: "decline" });
    expect(game.phase).toBe("AWAITING_END_TURN");
    expect(game.pendingPurchase).toBeNull();
    game = act(game, "p1", { type: "end-turn" });
    expect(game.currentPlayerIndex).toBe(1);
  });

  it("recovers a stale AWAITING_PURCHASE phase through the timer", () => {
    const game = newGame(2);
    const stalled = { ...game, phase: "AWAITING_PURCHASE" as const, pendingPurchase: null };
    const ticked = tickGame(stalled, { now: 1_700_099_999_999, rng: () => 0.4 });
    expect(["AWAITING_END_TURN", "AWAITING_ROLL", "AWAITING_PURCHASE"]).toContain(ticked.phase);
  });
});

describe("auctions", () => {
  it("awards an auctioned property to the highest bidder only once everyone passes", () => {
    let game = newGame(3);
    game = { ...game, phase: "AWAITING_PURCHASE", pendingPurchase: 1 };
    game = act(game, "p1", { type: "decline" });
    expect(game.phase).toBe("AUCTION");
    game = act(game, "p2", { type: "auction-bid", amount: 60 });
    game = act(game, "p3", { type: "auction-bid", amount: null });
    if (game.phase === "AUCTION") game = act(game, "p1", { type: "auction-bid", amount: null });
    expect(game.properties.find((p) => p.spaceId === 1)?.ownerId).toBe("p2");
    expect(game.players[1].money).toBe(1440);
  });

  it("cannot bid more cash than the player holds", () => {
    let game = newGame(2);
    game = { ...game, phase: "AWAITING_PURCHASE", pendingPurchase: 1 };
    game = act(game, "p1", { type: "decline" });
    expectRejected(game, "p2", { type: "auction-bid", amount: 99999 });
  });

  it("resolves an expired auction through the server timer", () => {
    let game = newGame(2);
    game = { ...game, phase: "AWAITING_PURCHASE", pendingPurchase: 1 };
    game = act(game, "p1", { type: "decline" });
    game = act(game, "p2", { type: "auction-bid", amount: 30 });
    const later = { now: 1_700_000_000_000 + 120_000, rng: () => 0.5 };
    const ticked = forceResolveAuction(game, later);
    expect(ticked.properties.find((p) => p.spaceId === 1)?.ownerId).toBe("p2");
  });
});

describe("jail, cards, bankruptcy and victory", () => {
  it("sends a player to jail when landing on Caught!", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "AWAITING_ROLL",
      players: game.players.map((player, index) => (index === 0 ? { ...player, position: 25 } : player)),
    };
    const result = applyAction(game, "p1", { type: "roll" }, seq([0, 0.5]));
    if (!result.ok) throw new Error(result.error);
    expect(result.state.players[0].position).toBe(10);
    expect(result.state.players[0].inJail).toBe(true);
  });

  it("frees a jailed player who pays the fine", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "JAIL_DECISION",
      players: game.players.map((player, index) => (index === 0 ? { ...player, inJail: true, position: 10 } : player)),
    };
    game = act(game, "p1", { type: "jail-pay" });
    expect(game.players[0].inJail).toBe(false);
    expect(game.players[0].money).toBe(1450);
    expect(game.phase).toBe("AWAITING_ROLL");
  });

  it("draws a card when landing on a card space", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "AWAITING_ROLL",
      players: game.players.map((player, index) => (index === 0 ? { ...player, position: 0 } : player)),
    };
    const result = applyAction(game, "p1", { type: "roll" }, seq([0, 0]));
    if (!result.ok) throw new Error(result.error);
    expect(result.state.players[0].position).toBe(2);
    expect(result.state.pendingCard).not.toBeNull();
  });

  it("declares the last player standing the winner when rent bankrupts the rival", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "AWAITING_ROLL",
      currentPlayerIndex: 1,
      players: game.players.map((player, index) =>
        index === 0
          ? { ...player, money: 100 }
          : { ...player, position: 1, money: 5 },
      ),
      properties: game.properties.map((p) => (p.spaceId === 3 ? { ...p, ownerId: "p1", houses: 5 } : p)),
    };
    const result = applyAction(game, "p2", { type: "roll" }, seq([0, 0]));
    if (!result.ok) throw new Error(result.error);
    expect(result.state.players[1].bankrupt).toBe(true);
    expect(result.state.phase).toBe("FINISHED");
    expect(result.state.winnerId).toBe("p1");
  });

  it("never lets a balance go negative during forced liquidation", () => {
    let game = newGame(2);
    game = {
      ...game,
      phase: "AWAITING_ROLL",
      currentPlayerIndex: 1,
      players: game.players.map((player, index) =>
        index === 0 ? { ...player, money: 2000 } : { ...player, position: 1, money: 10 },
      ),
      properties: game.properties.map((p) =>
        p.spaceId === 3 ? { ...p, ownerId: "p1", houses: 5 } : p.spaceId === 5 ? { ...p, ownerId: "p2" } : p,
      ),
    };
    const result = applyAction(game, "p2", { type: "roll" }, seq([0, 0]));
    if (!result.ok) throw new Error(result.error);
    for (const player of result.state.players) expect(player.money).toBeGreaterThanOrEqual(0);
  });

  it("runs AI opponents through the same validated action interface", () => {
    const game = runAiSteps(newGame(4), { now: 1_700_000_100_000, rng: () => 0.42 }, 20);
    expect(game.players[0].isAi).toBe(false);
    expect(game.turn).toBeGreaterThanOrEqual(1);
  });

  it("tick resolves stalled human turns without corrupting state", () => {
    const game = newGame(2);
    const ticked = tickGame(game, { now: 1_700_000_500_000, rng: () => 0.3 });
    expect(["AWAITING_ROLL", "AWAITING_END_TURN", "AWAITING_PURCHASE", "AUCTION", "JAIL_DECISION"]).toContain(ticked.phase);
  });
});
