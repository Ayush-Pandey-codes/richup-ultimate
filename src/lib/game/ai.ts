import { propertyOf, rentFor, stateSpaceAt, stateGroupSpaces, applyAction, currentPlayer } from "./engine";
import type { AiDifficulty, EngineContext, GameAction, GameState, PlayerState } from "./types";

const RESERVE: Record<AiDifficulty, number> = { easy: 60, medium: 220, hard: 380 };
const RISK: Record<AiDifficulty, number> = { easy: 0.6, medium: 0.85, hard: 1.05 };

function difficulty(player: PlayerState): AiDifficulty {
  return player.aiDifficulty ?? "medium";
}

function groupCount(state: GameState, playerId: string, group: Parameters<typeof stateGroupSpaces>[1]): number {
  return stateGroupSpaces(state, group).filter((space) => propertyOf(state, space.id).ownerId === playerId).length;
}

/** Rough economic value used for purchases, trades and auctions. */
export function propertyValue(state: GameState, playerId: string, spaceId: number): number {
  const space = stateSpaceAt(state, spaceId);
  const price = space.price ?? 0;
  if (!space.group) return space.type === "railroad" ? price * 1.15 : price * 0.9;
  const owned = groupCount(state, playerId, space.group);
  const total = stateGroupSpaces(state, space.group).length;
  if (owned === total - 1) return price * 1.6;
  if (owned > 0) return price * 1.2;
  return price * 0.9;
}

function bidCap(state: GameState, player: PlayerState, spaceId: number): number {
  const space = stateSpaceAt(state, spaceId);
  const base = space.price ?? 0;
  const factor = RISK[difficulty(player)];
  const cap = Math.min(player.money * factor, base * (difficulty(player) === "hard" ? 1.15 : 0.95));
  return Math.floor(cap / 10) * 10;
}

function choosePurchase(state: GameState, player: PlayerState): GameAction {
  const spaceId = state.pendingPurchase;
  if (spaceId === null) return { type: "decline" };
  const price = stateSpaceAt(state, spaceId).price ?? 0;
  const value = propertyValue(state, player.id, spaceId);
  const reserve = RESERVE[difficulty(player)];
  const wantsIt = value >= price || player.money - price >= reserve * 2;
  if (player.money >= price && wantsIt && player.money - price >= reserve) return { type: "buy" };
  return { type: "decline" };
}

function chooseAuction(state: GameState, player: PlayerState): GameAction {
  const auction = state.auction;
  if (!auction) return { type: "auction-bid", amount: null };
  const cap = bidCap(state, player, auction.spaceId);
  const nextBid = Math.max(auction.startingBid, auction.currentBid + 10);
  if (nextBid > cap || nextBid > player.money) return { type: "auction-bid", amount: null };
  return { type: "auction-bid", amount: nextBid };
}

function chooseBuild(state: GameState, player: PlayerState): GameAction | null {
  if (player.money < 400) return null;
  const candidates = state.properties
    .filter((property) => {
      const space = stateSpaceAt(state, property.spaceId);
      if (space.type !== "property" || !space.group) return false;
      if (property.ownerId !== player.id) return false;
      if (property.houses >= state.rules.maxHouses) return false;
      if (!stateGroupSpaces(state, space.group).every((entry) => propertyOf(state, entry.id).ownerId === player.id)) return false;
      if (stateGroupSpaces(state, space.group).some((entry) => propertyOf(state, entry.id).mortgaged)) return false;
      const group = stateGroupSpaces(state, space.group).map((entry) => propertyOf(state, entry.id).houses);
      return property.houses === Math.min(...group);
    })
    .sort((a, b) => (stateSpaceAt(state, b.spaceId).price ?? 0) - (stateSpaceAt(state, a.spaceId).price ?? 0));

  const target = candidates[0];
  if (!target) return null;
  const cost = stateSpaceAt(state, target.spaceId).houseCost ?? 0;
  const cushion = RESERVE[difficulty(player)] + 150;
  if (player.money - cost < cushion) return null;
  return { type: "build", spaceId: target.spaceId };
}

function chooseMortgage(state: GameState, player: PlayerState): GameAction | null {
  if (player.money > 150) return null;
  const candidate = state.properties
    .filter((property) => property.ownerId === player.id && !property.mortgaged && property.houses === 0)
    .sort((a, b) => (stateSpaceAt(state, a.spaceId).price ?? 0) - (stateSpaceAt(state, b.spaceId).price ?? 0))[0];
  if (!candidate) return null;
  return { type: "mortgage", spaceId: candidate.spaceId };
}

/**
 * World-event awareness: rent multipliers change what a deed is worth, and
 * hard AIs take investment offers when they hold a healthy reserve.
 */
function maybeInvest(state: GameState, player: PlayerState): GameAction | null {
  if (!state.rules.investmentsEnabled || state.world.offers.length === 0) return null;
  const reserves: Record<AiDifficulty, number> = { easy: 900, medium: 700, hard: 500 };
  const offer = [...state.world.offers]
    .filter((entry) => entry.cost <= player.money - reserves[difficulty(player)])
    .sort((a, b) => b.baseReturn - a.baseReturn)[0];
  if (!offer) return null;
  const active = state.world.active.length;
  const enthusiasm = difficulty(player) === "hard" ? 1 : 0.7;
  if (offer.cost * enthusiasm > player.money * 0.5) return null;
  if (active === 0 && difficulty(player) === "easy") return null;
  return { type: "invest", offerId: offer.id };
}

function maybeStartTrade(state: GameState, player: PlayerState): GameAction | null {
  if (difficulty(player) === "easy") return null;
  if (state.trade) return null;
  const groups = new Set(
    state.properties
      .filter((property) => property.ownerId === player.id && stateSpaceAt(state, property.spaceId).group)
      .map((property) => stateSpaceAt(state, property.spaceId).group),
  );
  for (const group of groups) {
    if (!group) continue;
    const spaces = stateGroupSpaces(state, group);
    if (groupCount(state, player.id, group) !== spaces.length - 1) continue;
    const missing = spaces.find((space) => propertyOf(state, space.id).ownerId !== player.id);
    if (!missing) continue;
    const property = propertyOf(state, missing.id);
    if (!property.ownerId || property.mortgaged || property.houses > 0) continue;
    const owner = state.players.find((entry) => entry.id === property.ownerId);
    if (!owner || owner.bankrupt) continue;
    const price = missing.price ?? 0;
    const offer = Math.min(Math.floor(player.money - RESERVE[difficulty(player)]), Math.round(price * 1.6));
    if (offer < price) continue;
    return {
      type: "trade-offer",
      toId: owner.id,
      offerCash: offer,
      requestCash: 0,
      offerProperties: [],
      requestProperties: [missing.id],
    };
  }
  return null;
}

export function chooseAiAction(state: GameState, player: PlayerState): GameAction | null {
  switch (state.phase) {
    case "AWAITING_PURCHASE":
      return choosePurchase(state, player);
    case "AUCTION":
      return chooseAuction(state, player);
    case "JAIL_DECISION": {
      if (player.jailCards > 0) return { type: "jail-card" };
      if (player.money > 400 && state.rules.jailFine <= player.money) return { type: "jail-pay" };
      return { type: "roll" };
    }
    case "AWAITING_ROLL":
    case "TURN_START": {
      if (player.inJail) return player.jailCards > 0 ? { type: "jail-card" } : { type: "roll" };
      const invest = maybeInvest(state, player);
      if (invest) return invest;
      return { type: "roll" };
    }
    case "AWAITING_END_TURN": {
      const invest = maybeInvest(state, player);
      if (invest) return invest;
      const build = chooseBuild(state, player);
      if (build) return build;
      const mortgage = chooseMortgage(state, player);
      if (mortgage) return mortgage;
      return { type: "end-turn" };
    }
    default:
      return null;
  }
}

function safeFallback(state: GameState, player: PlayerState): GameAction | null {
  switch (state.phase) {
    case "AWAITING_PURCHASE":
      return { type: "decline" };
    case "AWAITING_END_TURN":
      return { type: "end-turn" };
    case "AWAITING_ROLL":
    case "TURN_START":
    case "JAIL_DECISION":
      return { type: "roll" };
    case "AWAITING_TRADE":
      return state.trade?.toId === player.id ? { type: "trade-respond", accept: false } : null;
    default:
      return null;
  }
}

function tradeDecision(state: GameState, player: PlayerState): { accept: boolean } {
  const trade = state.trade;
  if (!trade) return { accept: false };
  const incoming = trade.offerCash + trade.offerProperties.reduce((sum, id) => sum + propertyValue(state, player.id, id), 0);
  const outgoing = trade.requestCash + trade.requestProperties.reduce((sum, id) => sum + propertyValue(state, player.id, id), 0);
  if (trade.requestCash > player.money) return { accept: false };
  const threshold = difficulty(player) === "hard" ? 1.1 : difficulty(player) === "easy" ? 0.85 : 1;
  return { accept: incoming >= outgoing * threshold };
}

/** Runs AI actions plus AI trade responses. Never mutates game state directly. */
export function runAiSteps(input: GameState, ctx: EngineContext, maxSteps = 90): GameState {
  let state = input;
  let steps = 0;

  while (steps < maxSteps) {
    steps += 1;
    if (state.phase === "FINISHED") break;

    if (state.trade) {
      const recipient = state.players.find((entry) => entry.id === state.trade?.toId);
      if (recipient?.isAi) {
        const result = applyAction(state, recipient.id, { type: "trade-respond", accept: tradeDecision(state, recipient).accept }, ctx);
        if (result.ok) {
          state = result.state;
          continue;
        }
        const rejected = applyAction(state, recipient.id, { type: "trade-respond", accept: false }, ctx);
        if (rejected.ok) {
          state = rejected.state;
          continue;
        }
      }
      break;
    }

    if (state.phase === "AUCTION" && state.auction) {
      const auction = state.auction;
      const bidder = state.players.find(
        (entry) =>
          entry.isAi &&
          !entry.bankrupt &&
          !auction.passed.includes(entry.id) &&
          entry.id !== auction.currentBidderId,
      );
      if (!bidder) break;
      const result = applyAction(state, bidder.id, chooseAuction(state, bidder), ctx);
      if (!result.ok) {
        const pass = applyAction(state, bidder.id, { type: "auction-bid", amount: null }, ctx);
        if (!pass.ok) break;
        state = pass.state;
        continue;
      }
      state = result.state;
      continue;
    }

    const actor = currentPlayer(state);
    if (!actor || !actor.isAi) break;
    const trade = maybeStartTrade(state, actor);
    const action = trade ?? chooseAiAction(state, actor);
    if (!action) break;
    const result = applyAction(state, actor.id, action, ctx);
    if (result.ok) {
      state = result.state;
      continue;
    }
    const fallback = safeFallback(state, actor);
    if (!fallback) break;
    const fallbackResult = applyAction(state, actor.id, fallback, ctx);
    if (!fallbackResult.ok) break;
    state = fallbackResult.state;
  }

  return state;
}

/** Heuristic rent preview used by the client property inspector. */
export function rentPreview(state: GameState, spaceId: number, diceTotal = 7): number {
  return rentFor(state, spaceId, diceTotal);
}
