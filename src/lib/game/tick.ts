import { applyAction, forceResolveAuction, currentPlayer, playerById, pushEvent } from "./engine";
import { runAiSteps } from "./ai";
import type { EngineContext, GameState } from "./types";

const DISCONNECT_GRACE_MS = 60_000; // 60 seconds before converting to AI
const DISCONNECT_WARNING_MS = 30_000; // 30 seconds warning
const TURN_WARNING_MS = 10_000; // 10 seconds before turn timeout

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

  // Handle disconnected players - convert to AI after grace period
  for (const player of state.players) {
    if (player.isDisconnected && player.disconnectedAt && !player.isAi && !player.bankrupt) {
      const disconnectedDuration = ctx.now - player.disconnectedAt;
      if (disconnectedDuration >= DISCONNECT_GRACE_MS) {
        // Convert to AI
        player.isAi = true;
        player.aiDifficulty = "medium";
        player.isDisconnected = false;
        player.disconnectedAt = undefined;
        pushEvent(state, { type: "system", message: `${player.name} was replaced by an AI (disconnected).`, playerId: player.id });
      } else if (disconnectedDuration >= DISCONNECT_WARNING_MS && disconnectedDuration < DISCONNECT_GRACE_MS) {
        // Warning event (only fire once at the 30s mark)
        if (!player._disconnectWarned) {
          pushEvent(state, { type: "system", message: `${player.name} has been disconnected for ${Math.round(disconnectedDuration / 1000)}s. Will be replaced by AI in ${Math.round((DISCONNECT_GRACE_MS - disconnectedDuration) / 1000)}s.`, playerId: player.id });
          player._disconnectWarned = true;
        }
      } else {
        // Reset warning flag if reconnected
        player._disconnectWarned = false;
      }
    }
  }

  // Turn timeout warning (10s before deadline)
  const actor = currentPlayer(state);
  if (actor && !actor.isAi && !actor.bankrupt && state.turnDeadline) {
    const timeLeft = state.turnDeadline - ctx.now;
    if (timeLeft > 0 && timeLeft <= TURN_WARNING_MS && !actor._turnWarned) {
      pushEvent(state, { type: "system", message: `${actor.name}, your turn ends in ${Math.ceil(timeLeft / 1000)} seconds!`, playerId: actor.id });
      actor._turnWarned = true;
    } else if (timeLeft > TURN_WARNING_MS) {
      // Reset warning flag when time is refreshed
      actor._turnWarned = false;
    }
  }

  if (
    ["AWAITING_ROLL", "TURN_START", "JAIL_DECISION", "AWAITING_PURCHASE", "AWAITING_END_TURN"].includes(state.phase) &&
    ctx.now > state.turnDeadline
  ) {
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
