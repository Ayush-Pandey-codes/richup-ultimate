import { applyAction, forceResolveAuction, currentPlayer, playerById } from "./engine";
import { runAiSteps } from "./ai";
import type { EngineContext, GameState } from "./types";

/**
 * Server-side clock. Resolves auction deadlines, expired human turns and then
 * gives AI players the opportunity to act. Called on every state read and after
 * every player action, always inside a row-locked transaction by the caller.
 */
export function tickGame(input: GameState, ctx: EngineContext): GameState {
  let state = input;
  if (state.phase === "FINISHED") return state;

  if (state.phase === "AUCTION" && state.auction && ctx.now >= state.auction.deadline) {
    state = forceResolveAuction(state, ctx);
  }

  if (state.phase === "AWAITING_TRADE" && state.trade && ctx.now - state.trade.createdAt > 60_000) {
    const recipient = playerById(state, state.trade.toId);
    if (recipient) {
      const result = applyAction(state, recipient.id, { type: "trade-respond", accept: false }, ctx);
      if (result.ok) state = result.state;
    }
  }

  if (
    ["AWAITING_ROLL", "TURN_START", "JAIL_DECISION", "AWAITING_PURCHASE", "AWAITING_END_TURN"].includes(state.phase) &&
    ctx.now > state.turnDeadline
  ) {
    const actor = currentPlayer(state);
    if (actor && !actor.isAi && !actor.bankrupt) {
      const action =
        state.phase === "AWAITING_PURCHASE"
          ? ({ type: "decline" } as const)
          : state.phase === "AWAITING_END_TURN"
            ? ({ type: "end-turn" } as const)
            : ({ type: "roll" } as const);
      const result = applyAction(state, actor.id, action, ctx);
      if (result.ok) {
        state = result.state;
        state.turnDeadline = ctx.now + 30_000;
      }
    }
  }

  return runAiSteps(state, ctx);
}

export function rngFromSeed(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
