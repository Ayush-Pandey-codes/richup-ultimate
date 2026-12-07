import { BOARD, groupSpaces, isOwnable, spaceAt, getBoard, type BoardMapKey } from "./board";
import { drawCard, type GameCard } from "./cards";
import {
  addLaps,
  configureWorldHooks,
  globalModifiers,
  initialWorld,
  spaceModifiers,
  syncWorld,
  type ActiveWorldEvent,
} from "./world";
import {
  BASE_RULES,
  MODE_RULES,
  type ActionRejection,
  type ActionResult,
  type ColorGroup,
  type EngineContext,
  type GameAction,
  type GameEvent,
  type GameMode,
  type GameRules,
  type GameState,
  type NewPlayerInput,
  type PlayerState,
  type PropertyState,
  type BoardSpace,
  type TeamState,
} from "./types";

let eventSeq = 0;

function eventId(): string {
  eventSeq += 1;
  return `e${eventSeq.toString(36)}`;
}

export function pushEvent(state: GameState, event: Omit<GameEvent, "id" | "at">): void {
  state.events.push({ ...event, id: eventId(), at: state.updatedAt });
  if (state.events.length > 120) state.events.splice(0, state.events.length - 120);
}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

function isFinished(state: GameState): boolean {
  return (state.phase as string) === "FINISHED";
}

export function getStateBoard(state: GameState): readonly BoardSpace[] {
  return getBoard(state.rules.boardMap);
}

export function stateSpaceAt(state: GameState, position: number): BoardSpace {
  return spaceAt(getStateBoard(state), position);
}

export function stateGroupSpaces(state: GameState, group: ColorGroup): BoardSpace[] {
  return groupSpaces(getStateBoard(state), group);
}

export function playerById(state: GameState, id: string): PlayerState | undefined {
  return state.players.find((player) => player.id === id);
}

export function currentPlayer(state: GameState): PlayerState | undefined {
  return state.players[state.currentPlayerIndex];
}

export function propertyOf(state: GameState, spaceId: number): PropertyState {
  const property = state.properties.find((entry) => entry.spaceId === spaceId);
  if (!property) throw new Error(`Unknown property ${spaceId}`);
  return property;
}

export function ownsAllGroup(state: GameState, ownerId: string | string[], group: ColorGroup): boolean {
  const ownerIds = Array.isArray(ownerId) ? ownerId : [ownerId];
  const spaces = stateGroupSpaces(state, group);
  return spaces.every((space) => ownerIds.includes(propertyOf(state, space.id).ownerId ?? ""));
}

function ownedOfType(state: GameState, ownerId: string | string[], type: "railroad" | "utility"): number {
  const ownerIds = Array.isArray(ownerId) ? ownerId : [ownerId];
  return getStateBoard(state).filter((space) => space.type === type && ownerIds.includes(propertyOf(state, space.id).ownerId ?? "")).length;
}

/** Event-adjusted market value of a deed (used for mortgages, trades and net worth). */
export function propertyValue(state: GameState, spaceId: number): number {
  const space = stateSpaceAt(state, spaceId);
  const price = space.price ?? 0;
  const modifiers = spaceModifiers(state, space.group, space.type);
  return Math.round(price * modifiers.value);
}

export function buildCostFor(state: GameState, spaceId: number): number {
  const space = stateSpaceAt(state, spaceId);
  const base = space.houseCost ?? 0;
  return Math.max(10, Math.round(base * spaceModifiers(state, space.group, space.type).buildCost));
}

export function goSalaryFor(state: GameState): number {
  return Math.round(state.rules.goSalary * globalModifiers(state).salary);
}

export function taxFor(state: GameState, spaceId: number): number {
  const space = stateSpaceAt(state, spaceId);
  return Math.round((space.tax ?? 0) * globalModifiers(state).tax);
}

/** Get available money for a player (team money if teams enabled). */
function getPlayerMoney(state: GameState, player: PlayerState): number {
  if (state.rules.teamsEnabled && player.teamId !== undefined && state.teams) {
    return state.teams.find((t) => t.id === player.teamId)?.money ?? 0;
  }
  return player.money;
}

/** Set money for a player (updates team money if teams enabled). */
function setPlayerMoney(state: GameState, player: PlayerState, amount: number): void {
  if (state.rules.teamsEnabled && player.teamId !== undefined && state.teams) {
    const team = state.teams.find((t) => t.id === player.teamId);
    if (team) team.money = amount;
  } else {
    player.money = amount;
  }
}

/** Add money to a player (adds to team money if teams enabled). */
function addPlayerMoney(state: GameState, player: PlayerState, amount: number): void {
  if (state.rules.teamsEnabled && player.teamId !== undefined && state.teams) {
    const team = state.teams.find((t) => t.id === player.teamId);
    if (team) team.money += amount;
  } else {
    player.money += amount;
  }
}

export function netWorth(state: GameState, player: PlayerState): number {
  let total = getPlayerMoney(state, player);
  for (const property of state.properties) {
    if (property.ownerId !== player.id) continue;
    const space = stateSpaceAt(state, property.spaceId);
    total += propertyValue(state, space.id) * (property.mortgaged ? 0.5 : 1);
    total += property.houses * (space.houseCost ?? 0);
  }
  return total;
}

export function rentFor(state: GameState, spaceId: number, diceTotal: number): number {
  const space = stateSpaceAt(state, spaceId);
  if (!isOwnable(space)) return 0;
  const property = propertyOf(state, spaceId);
  if (!property.ownerId || property.mortgaged) return 0;
  const multiplier = state.rules.rentMultiplier * spaceModifiers(state, space.group, space.type).rent;
  if (space.type === "railroad") {
    const count = ownedOfType(state, property.ownerId, "railroad");
    return Math.round(25 * Math.pow(2, Math.max(0, count - 1)) * multiplier);
  }
  if (space.type === "utility") {
    const count = ownedOfType(state, property.ownerId, "utility");
    return Math.round((count >= 2 ? 10 : 4) * Math.max(2, diceTotal) * multiplier);
  }
  if (space.type !== "property" || !space.rent) return 0;
  if (property.houses > 0) {
    const rent = space.rent[Math.min(property.houses, space.rent.length - 1)] ?? 0;
    return Math.round(rent * multiplier);
  }
  const base = space.rent[0] ?? 0;
  const fullGroup = space.group ? ownsAllGroup(state, property.ownerId, space.group) : false;
  return Math.round(base * (fullGroup ? 2 : 1) * multiplier);
}

function credit(state: GameState, player: PlayerState, amount: number): void {
  const gain = Math.round(amount);
  if (state.rules.teamsEnabled && player.teamId !== undefined && state.teams) {
    const team = state.teams.find((t) => t.id === player.teamId);
    if (team) team.money += gain;
  } else {
    player.money += gain;
  }
}

function bankPot(state: GameState, amount: number): void {
  if (state.rules.freeParkingJackpot) state.freeParkingPot += Math.round(amount);
}

/** Sell houses/mortgages automatically so a debt can be covered when possible. */
function raiseCash(state: GameState, player: PlayerState, target: number): void {
  const currentMoney = getPlayerMoney(state, player);
  if (currentMoney >= target) return;
  
  // Liquidate team assets if in teams mode, otherwise player assets
  const teamPlayerIds = state.rules.teamsEnabled && player.teamId !== undefined
    ? state.players.filter((p) => p.teamId === player.teamId).map((p) => p.id)
    : [player.id];
    
  const owned = state.properties
    .filter((property) => teamPlayerIds.includes(property.ownerId ?? ""))
    .sort((a, b) => (stateSpaceAt(state, b.spaceId).price ?? 0) - (stateSpaceAt(state, a.spaceId).price ?? 0));

  for (const property of owned) {
    if (getPlayerMoney(state, player) >= target) return;
    const space = stateSpaceAt(state, property.spaceId);
    while (property.houses > 0) {
      if (getPlayerMoney(state, player) >= target) return;
      const refund = Math.floor((space.houseCost ?? 0) / 2);
      property.houses -= 1;
      addPlayerMoney(state, player, refund);
      pushEvent(state, {
        type: "sell",
        message: `${player.name} liquidated a building on ${space.name} for $${refund}.`,
        playerId: player.id,
        spaceId: property.spaceId,
        amount: refund,
      });
    }
  }

  for (const property of owned) {
    if (getPlayerMoney(state, player) >= target) return;
    if (property.mortgaged || property.houses > 0) continue;
    const space = stateSpaceAt(state, property.spaceId);
    const value = Math.floor((space.price ?? 0) / 2);
    property.mortgaged = true;
    addPlayerMoney(state, player, value);
    pushEvent(state, {
      type: "mortgage",
      message: `${player.name} mortgaged ${space.name} for $${value}.`,
      playerId: player.id,
      spaceId: property.spaceId,
      amount: value,
    });
  }
}

function checkVictory(state: GameState): void {
  if (state.phase === "FINISHED") return;
  
  if (state.rules.teamsEnabled && state.teams && state.teams.length > 0) {
    // Teams mode: check which teams still have alive players
    const aliveTeams = state.teams.filter((team) => 
      team.members.some((memberId) => {
        const player = playerById(state, memberId);
        return player && !player.bankrupt;
      })
    );
    
    if (aliveTeams.length <= 1) {
      const winningTeam = aliveTeams[0];
      state.phase = "FINISHED";
      state.winnerId = winningTeam ? winningTeam.members[0] : null; // Use first member as winner id for compatibility
      state.auction = null;
      state.trade = null;
      state.pendingPurchase = null;
      pushEvent(state, {
        type: "victory",
        message: winningTeam ? `${winningTeam.name} wins Richup Ultimate!` : "All teams eliminated — no winner.",
        playerId: winningTeam?.members[0],
      });
    }
  } else {
    // Standard mode
    const alive = state.players.filter((player) => !player.bankrupt);
    if (alive.length <= 1) {
      const winner = alive[0];
      state.phase = "FINISHED";
      state.winnerId = winner ? winner.id : null;
      state.auction = null;
      state.trade = null;
      state.pendingPurchase = null;
      pushEvent(state, {
        type: "victory",
        message: winner ? `${winner.name} wins Richup Ultimate!` : "Everyone is bankrupt — no winner.",
        playerId: winner?.id,
      });
    }
  }
}

function bankruptcy(state: GameState, player: PlayerState, creditorId: string | null): void {
  const creditor = creditorId ? playerById(state, creditorId) : undefined;
  
  // In teams mode, don't mark individual players bankrupt - the team shares money
  // Only mark bankrupt if the whole team is eliminated (handled in checkVictory)
  if (state.rules.teamsEnabled && player.teamId !== undefined && state.teams) {
    // Transfer assets to creditor or teammates
    if (creditor && creditor.id !== player.id) {
      // Credit the creditor's team
      credit(state, creditor, getPlayerMoney(state, player));
    } else {
      // Distribute remaining money to teammates
      const teammates = state.players.filter((p) => p.teamId === player.teamId && p.id !== player.id && !p.bankrupt);
      if (teammates.length > 0) {
        const share = Math.floor(getPlayerMoney(state, player) / teammates.length);
        for (const teammate of teammates) {
          addPlayerMoney(state, teammate, share);
        }
      }
    }
    player.money = 0;
    player.bankrupt = true; // Mark as eliminated from active play
  } else {
    // Standard mode
    player.bankrupt = true;
    if (creditor && creditor.id !== player.id) credit(state, creditor, player.money);
    player.money = 0;
  }
  
  player.inJail = false;
  player.jailCards = 0;
  for (const property of state.properties) {
    if (property.ownerId !== player.id) continue;
    property.houses = 0;
    if (creditor) {
      property.ownerId = creditor.id;
    } else if (state.rules.teamsEnabled && player.teamId !== undefined) {
      // Transfer to a teammate if possible
      const teammate = state.players.find((p) => p.teamId === player.teamId && p.id !== player.id && !p.bankrupt);
      property.ownerId = teammate?.id ?? null;
      property.mortgaged = false;
    } else {
      property.ownerId = null;
      property.mortgaged = false;
    }
  }
  pushEvent(state, {
    type: "bankrupt",
    message: `${player.name} is eliminated.`,
    playerId: player.id,
  });
  if (state.trade && (state.trade.fromId === player.id || state.trade.toId === player.id)) {
    state.trade = null;
  }
  checkVictory(state);
}

/**
 * Move money from a player to a creditor (or the bank / free-parking pot).
 * In teams mode, uses team money pool.
 * Never allows a negative balance: assets are liquidated first, then bankruptcy.
 */
function payMoney(
  state: GameState,
  payer: PlayerState,
  amount: number,
  creditorId: string | null,
  label: string,
  spaceId?: number,
): "paid" | "bankrupt" {
  const due = Math.max(0, Math.round(amount));
  if (due === 0) return "paid";
  
  // Get available money (team or individual)
  const availableMoney = state.rules.teamsEnabled && payer.teamId !== undefined && state.teams
    ? state.teams.find((t) => t.id === payer.teamId)?.money ?? 0
    : payer.money;
    
  if (availableMoney < due) raiseCash(state, payer, due);
  
  const availableMoneyAfter = state.rules.teamsEnabled && payer.teamId !== undefined && state.teams
    ? state.teams.find((t) => t.id === payer.teamId)?.money ?? 0
    : payer.money;
    
  if (availableMoneyAfter < due) {
    pushEvent(state, {
      type: "bankrupt",
      message: `${payer.name} cannot cover ${label} ($${due}).`,
      playerId: payer.id,
      amount: due,
    });
    bankruptcy(state, payer, creditorId);
    return "bankrupt";
  }
  
  // Deduct from team or individual
  if (state.rules.teamsEnabled && payer.teamId !== undefined && state.teams) {
    const team = state.teams.find((t) => t.id === payer.teamId);
    if (team) team.money -= due;
  } else {
    payer.money -= due;
  }
  
  if (creditorId) {
    const creditor = playerById(state, creditorId);
    if (creditor && !creditor.bankrupt) credit(state, creditor, due);
  } else {
    bankPot(state, due);
  }
  return "paid";
}

function sendToJail(state: GameState, player: PlayerState): void {
  player.position = 10;
  player.inJail = true;
  player.jailTurns = 0;
  state.doublesRolled = 0;
  state.rollAgain = false;
  pushEvent(state, { type: "jail", message: `${player.name} is sent to Detention.`, playerId: player.id, spaceId: 10 });
}

function advancePosition(state: GameState, player: PlayerState, steps: number, ctx: EngineContext): void {
  const from = player.position;
  const board = getStateBoard(state);
  const raw = from + steps;
  const laps = Math.floor(raw / board.length);
  const wrapped = ((raw % board.length) + board.length) % board.length;
  const salary = goSalaryFor(state);
  if (laps > 0 && salary > 0) {
    credit(state, player, salary * laps);
    pushEvent(state, {
      type: "move",
      message: `${player.name} passes the Start Gate and collects $${salary * laps}.`,
      playerId: player.id,
      amount: salary * laps,
      from,
      to: wrapped,
    });
  }
  player.position = wrapped;
  if (player.position === 0) player.laps += 0;
  if (laps > 0) addLaps(state, player, laps, ctx);
}

function endTurnInternal(state: GameState, ctx: EngineContext): void {
  syncWorld(state, ctx);
  state.pendingPurchase = null;
  state.pendingCard = null;
  state.rollAgain = false;
  state.doublesRolled = 0;
  state.dice = null;
  
  if (state.rules.teamsEnabled && state.teams && state.teams.length > 0) {
    // Teams mode: alternate between teams, cycle through team members
    const aliveTeams = state.teams.filter((team) =>
      team.members.some((memberId) => {
        const player = playerById(state, memberId);
        return player && !player.bankrupt;
      })
    );
    if (aliveTeams.length <= 1) {
      checkVictory(state);
      return;
    }
    
    // Find next team
    let nextTeamIndex = (state.currentTeamIndex + 1) % aliveTeams.length;
    const nextTeam = aliveTeams[nextTeamIndex];
    
    // Find next alive player in that team (cycle through team members)
    const teamMembers = state.players.filter((p) => p.teamId === nextTeam.id && !p.bankrupt);
    if (teamMembers.length === 0) {
      // Fallback: should not happen due to aliveTeams filter
      checkVictory(state);
      return;
    }
    
    // Find the current player's index in their team to determine next team member
    const currentPlayer = state.players[state.currentPlayerIndex];
    let nextPlayer: PlayerState;
    
    if (currentPlayer && currentPlayer.teamId === nextTeam.id) {
      // Same team, get next member
      const currentMemberIndex = teamMembers.findIndex((p) => p.id === currentPlayer.id);
      const nextMemberIndex = (currentMemberIndex + 1) % teamMembers.length;
      nextPlayer = teamMembers[nextMemberIndex];
    } else {
      // Different team, start with first member of that team
      nextPlayer = teamMembers[0];
    }
    
    const nextIndex = state.players.findIndex((p) => p.id === nextPlayer.id);
    if (nextIndex === -1) {
      checkVictory(state);
      return;
    }
    
    // Increment round if we wrapped to the first team
    if (nextTeamIndex === 0) state.round += 1;
    state.currentTeamIndex = nextTeamIndex;
    state.currentPlayerIndex = nextIndex;
    state.turn += 1;
    state.phase = nextPlayer.inJail ? "JAIL_DECISION" : "AWAITING_ROLL";
    state.turnDeadline = ctx.now + state.rules.turnTimerSeconds * 1000;
    pushEvent(state, { type: "turn", message: `${nextPlayer.name}'s turn (${nextTeam.name}).`, playerId: nextPlayer.id });
  } else {
    // Standard mode
    const alive = state.players.filter((player) => !player.bankrupt);
    if (alive.length <= 1) {
      checkVictory(state);
      return;
    }
    let index = state.currentPlayerIndex;
    for (let step = 0; step < state.players.length; step += 1) {
      index = (index + 1) % state.players.length;
      if (!state.players[index].bankrupt) break;
    }
    if (index <= state.currentPlayerIndex) state.round += 1;
    state.currentPlayerIndex = index;
    state.turn += 1;
    const next = state.players[index];
    state.phase = next.inJail ? "JAIL_DECISION" : "AWAITING_ROLL";
    state.turnDeadline = ctx.now + state.rules.turnTimerSeconds * 1000;
    pushEvent(state, { type: "turn", message: `${next.name}'s turn.`, playerId: next.id });
  }
  checkVictory(state);
}

function finishTurnAfterResolution(state: GameState, ctx: EngineContext): void {
  if (isFinished(state)) return;
  // Rely on the pending-action state rather than the phase label: buy/decline
  // resolve while the phase still reads AWAITING_PURCHASE, and a stale phase
  // check previously deadlocked the turn.
  if (state.pendingPurchase !== null || state.auction) return;
  const player = currentPlayer(state);
  if (!player || player.bankrupt) {
    endTurnInternal(state, ctx);
    return;
  }
  if (state.rollAgain && !player.inJail && state.doublesRolled > 0) {
    state.phase = "AWAITING_ROLL";
    state.turnDeadline = ctx.now + state.rules.turnTimerSeconds * 1000;
    return;
  }
  state.phase = "AWAITING_END_TURN";
}

function startAuction(state: GameState, spaceId: number, ctx: EngineContext): void {
  const eligible = state.players.filter((player) => !player.bankrupt);
  if (state.rules.auctionsEnabled && eligible.length >= 2) {
    const space = stateSpaceAt(state, spaceId);
    state.auction = {
      spaceId,
      currentBid: 0,
      currentBidderId: null,
      passed: [],
      deadline: ctx.now + state.rules.auctionSeconds * 1000,
      startingBid: Math.max(10, Math.round((space.price ?? 100) * 0.25)),
    };
    state.phase = "AUCTION";
    state.pendingPurchase = null;
    pushEvent(state, {
      type: "auction",
      message: `${space.name} is up for auction — starting at $${state.auction.startingBid}.`,
      spaceId,
    });
    return;
  }
  state.pendingPurchase = null;
  state.phase = "RESOLVING_TILE";
  finishTurnAfterResolution(state, ctx);
}

function resolveAuction(state: GameState, ctx: EngineContext): void {
  const auction = state.auction;
  if (!auction) return;
  const space = stateSpaceAt(state, auction.spaceId);
  const property = propertyOf(state, auction.spaceId);
  if (auction.currentBidderId && auction.currentBid > 0 && property.ownerId === null) {
    const winner = playerById(state, auction.currentBidderId);
    if (winner && !winner.bankrupt && getPlayerMoney(state, winner) >= auction.currentBid) {
      addPlayerMoney(state, winner, -auction.currentBid);
      property.ownerId = winner.id;
      pushEvent(state, {
        type: "auction",
        message: `${winner.name} won ${space.name} for $${auction.currentBid}.`,
        playerId: winner.id,
        spaceId: space.id,
        amount: auction.currentBid,
      });
    } else {
      pushEvent(state, { type: "auction", message: `Auction for ${space.name} failed — funds unavailable.`, spaceId: space.id });
    }
  } else {
    pushEvent(state, { type: "auction", message: `No bids for ${space.name}; it stays with the bank.`, spaceId: space.id });
  }
  state.auction = null;
  state.phase = "AWAITING_END_TURN";
}

function applyCardEffect(state: GameState, player: PlayerState, card: GameCard, ctx: EngineContext, depth: number): void {
  pushEvent(state, {
    type: "card",
    message: `${player.name} drew ${card.title}: ${card.text}`,
    playerId: player.id,
  });
  state.pendingCard = { deck: "chance", title: card.title, text: card.text };
  const effect = card.effect;
  switch (effect.kind) {
    case "money": {
      if (effect.amount >= 0) {
        credit(state, player, effect.amount);
      } else {
        payMoney(state, player, -effect.amount, null, card.title);
      }
      break;
    }
    case "jail": {
      sendToJail(state, player);
      return;
    }
    case "jail-card": {
      player.jailCards += 1;
      break;
    }
    case "move-to": {
      const board = getStateBoard(state);
      const steps = (effect.spaceId - player.position + board.length) % board.length;
      advancePosition(state, player, steps, ctx);
      pushEvent(state, {
        type: "move",
        message: `${player.name} moves to ${stateSpaceAt(state, effect.spaceId).name}.`,
        playerId: player.id,
        to: effect.spaceId,
      });
      resolveTile(state, player, state.lastRoll ? state.lastRoll[0] + state.lastRoll[1] : 7, ctx, depth + 1);
      return;
    }
    case "move-by": {
      advancePosition(state, player, effect.steps, ctx);
      resolveTile(state, player, state.lastRoll ? state.lastRoll[0] + state.lastRoll[1] : 7, ctx, depth + 1);
      return;
    }
    case "pay-each": {
      for (const other of state.players) {
        if (other.id === player.id || other.bankrupt) continue;
        const result = payMoney(state, player, effect.amount, other.id, `${card.title} to ${other.name}`);
        if (result === "bankrupt") break;
      }
      break;
    }
    case "collect-each": {
      for (const other of state.players) {
        if (other.id === player.id || other.bankrupt) continue;
        payMoney(state, other, effect.amount, player.id, `${card.title} from ${other.name}`);
      }
      break;
    }
    case "repairs": {
      let owed = 0;
      for (const property of state.properties) {
        if (property.ownerId !== player.id) continue;
        owed += property.houses >= 5 ? effect.perHotel : property.houses * effect.perHouse;
      }
      if (owed > 0) payMoney(state, player, owed, null, `${card.title} repairs`);
      break;
    }
  }
}

function resolveTile(state: GameState, player: PlayerState, diceTotal: number, ctx: EngineContext, depth = 0): void {
  if (player.bankrupt || isFinished(state)) return;
  const space = stateSpaceAt(state, player.position);
  state.phase = "RESOLVING_TILE";

  switch (space.type) {
    case "go": {
      if (state.rules.salaryOnLandingGo) {
        const landingSalary = goSalaryFor(state);
        credit(state, player, landingSalary);
        pushEvent(state, {
          type: "move",
          message: `${player.name} lands on the Start Gate and collects $${landingSalary}.`,
          playerId: player.id,
          amount: landingSalary,
          spaceId: space.id,
        });
      }
      break;
    }
    case "free-parking": {
      if (state.rules.freeParkingJackpot && state.freeParkingPot > 0) {
        credit(state, player, state.freeParkingPot);
        pushEvent(state, {
          type: "system",
          message: `${player.name} collects the $${state.freeParkingPot} Free Park pot.`,
          playerId: player.id,
          amount: state.freeParkingPot,
          spaceId: space.id,
        });
        state.freeParkingPot = 0;
      }
      break;
    }
    case "go-to-jail": {
      sendToJail(state, player);
      break;
    }
    case "tax": {
      const amount = taxFor(state, space.id);
      pushEvent(state, { type: "tax", message: `${player.name} pays $${amount} ${space.name}.`, playerId: player.id, amount, spaceId: space.id });
      payMoney(state, player, amount, null, space.name, space.id);
      break;
    }
    case "chance":
    case "community": {
      if (depth > 3) break;
      const deck = space.type === "chance" ? "chance" : "community";
      const card = drawCard(deck, ctx.rng);
      state.pendingCard = { deck, title: card.title, text: card.text };
      applyCardEffect(state, player, card, ctx, depth);
      break;
    }
    case "property":
    case "railroad":
    case "utility": {
      const property = propertyOf(state, space.id);
      if (property.ownerId === null) {
        state.pendingPurchase = space.id;
        state.phase = "AWAITING_PURCHASE";
        pushEvent(state, {
          type: "system",
          message: `${player.name} may buy ${space.name} for $${space.price ?? 0}.`,
          playerId: player.id,
          spaceId: space.id,
        });
        return;
      }
      if (property.ownerId === player.id) {
        pushEvent(state, { type: "system", message: `${player.name} rests on home turf at ${space.name}.`, playerId: player.id, spaceId: space.id });
        break;
      }
      const owner = playerById(state, property.ownerId);
      if (!owner || property.mortgaged) break;
      const rent = rentFor(state, space.id, diceTotal);
      if (rent <= 0) break;
      pushEvent(state, {
        type: "rent",
        message: `${player.name} pays $${rent} rent to ${owner.name} for ${space.name}.`,
        playerId: player.id,
        amount: rent,
        spaceId: space.id,
      });
      payMoney(state, player, rent, owner.id, `rent on ${space.name}`, space.id);
      break;
    }
    default:
      break;
  }

  if (!isFinished(state)) finishTurnAfterResolution(state, ctx);
}

function ensureTurn(state: GameState, player: PlayerState): ActionRejection | null {
  const active = currentPlayer(state);
  if (!active || active.id !== player.id) return { ok: false, error: "It is not your turn." };
  if (player.bankrupt) return { ok: false, error: "Bankrupt players cannot act." };
  return null;
}

function canManage(state: GameState): boolean {
  return (
    !state.auction &&
    !state.trade &&
    ["AWAITING_ROLL", "AWAITING_END_TURN", "JAIL_DECISION"].includes(state.phase)
  );
}

function ownsProperty(state: GameState, playerId: string, spaceId: number): boolean {
  return propertyOf(state, spaceId).ownerId === playerId;
}

function groupHasBuildings(state: GameState, group: ColorGroup): boolean {
  return stateGroupSpaces(state, group).some((space) => propertyOf(state, space.id).houses > 0);
}

export function createGame(
  params: { id: string; mode: GameMode; rules?: Partial<GameRules>; players: NewPlayerInput[] },
  ctx: EngineContext,
): GameState {
  if (params.players.length < 2) throw new Error("A game needs at least 2 players.");
  if (params.players.length > 8) throw new Error("A game supports at most 8 players.");
  const rules: GameRules = { ...(MODE_RULES[params.mode] ?? BASE_RULES), ...(params.rules ?? {}) };
  
  // Team assignment for teams mode
  const teamCount = rules.teamsEnabled ? Math.min(rules.teamCount, params.players.length) : 0;
  const teamColors = ["#4ade80", "#38bdf8", "#a78bfa", "#fbbf24", "#fb7185", "#fb923c", "#22d3ee", "#f472b6"];
  const teamNames = ["Team Emerald", "Team Sapphire", "Team Amethyst", "Team Gold", "Team Rose", "Team Amber", "Team Cyan", "Team Magenta"];
  
  const players: PlayerState[] = params.players.map((input, index) => ({
    id: input.id,
    name: input.name.slice(0, 24),
    avatar: input.avatar,
    isAi: Boolean(input.isAi),
    aiDifficulty: input.aiDifficulty,
    money: rules.startingMoney,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailCards: 0,
    bankrupt: false,
    laps: 0,
    order: index,
    teamId: rules.teamsEnabled ? index % teamCount : undefined,
  }));
  
  // Initialize teams
  const teams: TeamState[] = [];
  if (rules.teamsEnabled && teamCount > 0) {
    for (let i = 0; i < teamCount; i++) {
      const members = players.filter((p) => p.teamId === i).map((p) => p.id);
      teams.push({
        id: i,
        name: teamNames[i] ?? `Team ${i + 1}`,
        color: teamColors[i % teamColors.length],
        money: rules.startingMoney * members.length,
        members,
      });
    }
  }
  
  // For teams mode, turn order alternates between teams
  // First player of team 0 starts
  let firstPlayerIndex = 0;
  if (rules.teamsEnabled) {
    // Find first player of team 0
    firstPlayerIndex = players.findIndex((p) => p.teamId === 0);
    if (firstPlayerIndex === -1) firstPlayerIndex = 0;
  }
  
  const state: GameState = {
    id: params.id,
    mode: params.mode,
    rules,
    phase: "AWAITING_ROLL",
    players,
    properties: getStateBoard({ rules } as GameState).filter(isOwnable).map((space) => ({
      spaceId: space.id,
      ownerId: null,
      houses: 0,
      mortgaged: false,
    })),
    currentPlayerIndex: firstPlayerIndex,
    turn: 1,
    round: 1,
    dice: null,
    lastRoll: null,
    doublesRolled: 0,
    rollAgain: false,
    pendingPurchase: null,
    pendingCard: null,
    auction: null,
    trade: null,
    freeParkingPot: 0,
    world: initialWorld(rules),
    events: [],
    winnerId: null,
    turnDeadline: ctx.now + rules.turnTimerSeconds * 1000,
    createdAt: ctx.now,
    updatedAt: ctx.now,
    teams,
    currentTeamIndex: rules.teamsEnabled ? 0 : 0,
  };
  pushEvent(state, {
    type: "system",
    message: `Match started (${params.mode} mode) with ${players.length} players. ${players[firstPlayerIndex].name} rolls first.`,
    playerId: players[firstPlayerIndex].id,
  });
  syncWorld(state, ctx);
  return state;
}

export function applyAction(
  input: GameState,
  playerId: string,
  action: GameAction,
  ctx: EngineContext,
): ActionResult {
  const state = clone(input);
  state.updatedAt = ctx.now;
  const player = playerById(state, playerId);
  if (!player) return { ok: false, error: "You are not part of this game." };
  if (state.phase === "FINISHED") return { ok: false, error: "This match is already finished." };

  switch (action.type) {
    case "roll": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      const allowed = ["AWAITING_ROLL", "TURN_START", "JAIL_DECISION"].includes(state.phase);
      if (!allowed) return { ok: false, error: "You cannot roll right now." };
      if (player.inJail) {
        const [a, b] = [rollDie(ctx), rollDie(ctx)];
        state.dice = [a, b];
        state.lastRoll = [a, b];
        if (a === b) {
          player.inJail = false;
          player.jailTurns = 0;
          state.doublesRolled = 0;
          pushEvent(state, { type: "jail", message: `${player.name} rolls doubles and leaves Detention.`, playerId: player.id, dice: [a, b] });
          advancePosition(state, player, a + b, ctx);
          state.phase = "RESOLVING_TILE";
          resolveTile(state, player, a + b, ctx);
        } else {
          player.jailTurns += 1;
          pushEvent(state, {
            type: "jail",
            message: `${player.name} fails to roll doubles (attempt ${player.jailTurns}/${state.rules.jailTurnsBeforeRelease}).`,
            playerId: player.id,
            dice: [a, b],
          });
          if (player.jailTurns >= state.rules.jailTurnsBeforeRelease) {
            const paid = payMoney(state, player, state.rules.jailFine, null, "Detention release fine");
            player.inJail = false;
            player.jailTurns = 0;
            if (paid === "paid" && !player.bankrupt) {
              pushEvent(state, { type: "jail", message: `${player.name} pays the $${state.rules.jailFine} fine and must move.`, playerId: player.id, amount: state.rules.jailFine });
              advancePosition(state, player, a + b, ctx);
              state.phase = "RESOLVING_TILE";
              resolveTile(state, player, a + b, ctx);
            }
          } else {
            state.phase = "AWAITING_END_TURN";
          }
        }
        break;
      }
      const [a, b] = [rollDie(ctx), rollDie(ctx)];
      state.dice = [a, b];
      state.lastRoll = [a, b];
      const doubles = a === b;
      if (doubles) state.doublesRolled += 1;
      else state.doublesRolled = 0;
      pushEvent(state, {
        type: "roll",
        message: `${player.name} rolls ${a} + ${b}${doubles ? " (doubles!)" : ""}.`,
        playerId: player.id,
        dice: [a, b],
      });
      if (doubles && state.doublesRolled >= 3) {
        pushEvent(state, { type: "jail", message: `Third doubles in a row — ${player.name} is sent to Detention.`, playerId: player.id });
        sendToJail(state, player);
        state.phase = "AWAITING_END_TURN";
        break;
      }
      state.rollAgain = doubles;
      advancePosition(state, player, a + b, ctx);
      state.phase = "RESOLVING_TILE";
      resolveTile(state, player, a + b, ctx);
      break;
    }

    case "buy": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (state.phase !== "AWAITING_PURCHASE" || state.pendingPurchase === null) {
        return { ok: false, error: "There is nothing to buy right now." };
      }
      const space = stateSpaceAt(state, state.pendingPurchase);
      const property = propertyOf(state, space.id);
      if (property.ownerId !== null) return { ok: false, error: "This property already has an owner." };
      const price = space.price ?? 0;
      if (getPlayerMoney(state, player) < price) return { ok: false, error: "You do not have enough cash to buy this property." };
      addPlayerMoney(state, player, -price);
      property.ownerId = player.id;
      pushEvent(state, {
        type: "purchase",
        message: `${player.name} bought ${space.name} for $${price}.`,
        playerId: player.id,
        spaceId: space.id,
        amount: price,
      });
      state.pendingPurchase = null;
      state.phase = "RESOLVING_TILE";
      finishTurnAfterResolution(state, ctx);
      break;
    }

    case "decline": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (state.phase !== "AWAITING_PURCHASE" || state.pendingPurchase === null) {
        return { ok: false, error: "There is no purchase to decline." };
      }
      const spaceId = state.pendingPurchase;
      state.pendingPurchase = null;
      pushEvent(state, { type: "system", message: `${player.name} passed on ${stateSpaceAt(state, spaceId).name}.`, playerId: player.id, spaceId });
      startAuction(state, spaceId, ctx);
      break;
    }

    case "end-turn": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (state.phase !== "AWAITING_END_TURN") return { ok: false, error: "You cannot end the turn yet." };
      endTurnInternal(state, ctx);
      break;
    }

    case "jail-pay": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (!player.inJail) return { ok: false, error: "You are not in Detention." };
      if (state.phase !== "JAIL_DECISION") return { ok: false, error: "You cannot pay the fine now." };
      const result = payMoney(state, player, state.rules.jailFine, null, "Detention release fine");
      if (result === "bankrupt") {
        finishTurnAfterResolution(state, ctx);
        break;
      }
      player.inJail = false;
      player.jailTurns = 0;
      state.phase = "AWAITING_ROLL";
      pushEvent(state, { type: "jail", message: `${player.name} pays $${state.rules.jailFine} and is released.`, playerId: player.id, amount: state.rules.jailFine });
      break;
    }

    case "jail-card": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (!player.inJail) return { ok: false, error: "You are not in Detention." };
      if (player.jailCards <= 0) return { ok: false, error: "You have no release card." };
      player.jailCards -= 1;
      player.inJail = false;
      player.jailTurns = 0;
      state.phase = "AWAITING_ROLL";
      pushEvent(state, { type: "jail", message: `${player.name} uses a release card.`, playerId: player.id });
      break;
    }

    case "build":
    case "sell-house":
    case "mortgage":
    case "unmortgage": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (!canManage(state)) return { ok: false, error: "Finish the pending action first." };
      const space = stateSpaceAt(state, action.spaceId);
      if (!isOwnable(space)) return { ok: false, error: "That space cannot be managed." };
      const property = propertyOf(state, space.id);
      if (property.ownerId !== player.id) return { ok: false, error: "You do not own that property." };

      if (action.type === "build") {
        if (space.type !== "property" || !space.group) return { ok: false, error: "Only city properties can be developed." };
        // In teams mode, any teammate can build if team owns the full group
        const ownerIds = state.rules.teamsEnabled && player.teamId !== undefined
          ? state.players.filter((p) => p.teamId === player.teamId).map((p) => p.id)
          : [player.id];
        if (!ownsAllGroup(state, ownerIds, space.group)) return { ok: false, error: "Your team must own the full colour group first." };
        if (stateGroupSpaces(state, space.group).some((entry) => propertyOf(state, entry.id).mortgaged)) {
          return { ok: false, error: "Lift all mortgages in this group first." };
        }
        if (property.houses >= state.rules.maxHouses) return { ok: false, error: "This property is fully developed." };
        const group = stateGroupSpaces(state, space.group).map((entry) => propertyOf(state, entry.id).houses);
        if (property.houses > Math.min(...group)) return { ok: false, error: "Build evenly across the colour group." };
        const cost = buildCostFor(state, space.id);
        if (getPlayerMoney(state, player) < cost) return { ok: false, error: "Not enough cash to build." };
        const bankHouses = state.properties.reduce((total, entry) => total + (entry.houses >= 1 && entry.houses <= 4 ? entry.houses : 0), 0);
        const bankHotels = state.properties.reduce((total, entry) => total + (entry.houses >= 5 ? 1 : 0), 0);
        if (property.houses === 4) {
          if (bankHotels >= state.rules.bankHotels) return { ok: false, error: "The bank has no hotels left." };
        } else if (bankHouses >= state.rules.bankHouses) {
          return { ok: false, error: "The bank has no houses left." };
        }
        addPlayerMoney(state, player, -cost);
        property.houses += 1;
        pushEvent(state, {
          type: "build",
          message: `${player.name} built ${property.houses >= 5 ? "a hotel" : "a house"} on ${space.name} for $${cost}.`,
          playerId: player.id,
          spaceId: space.id,
          amount: cost,
        });
        break;
      }

      if (action.type === "sell-house") {
        if (property.houses <= 0) return { ok: false, error: "There is nothing to sell here." };
        if (space.group) {
          const group = stateGroupSpaces(state, space.group).map((entry) => propertyOf(state, entry.id).houses);
          if (property.houses < Math.max(...group)) return { ok: false, error: "Sell evenly across the colour group." };
        }
        property.houses -= 1;
        const refund = Math.floor((space.houseCost ?? 0) / 2);
        addPlayerMoney(state, player, refund);
        pushEvent(state, {
          type: "sell",
          message: `${player.name} sold a building on ${space.name} for $${refund}.`,
          playerId: player.id,
          spaceId: space.id,
          amount: refund,
        });
        break;
      }

      if (action.type === "mortgage") {
        if (property.mortgaged) return { ok: false, error: "Already mortgaged." };
        if (property.houses > 0) return { ok: false, error: "Sell buildings on this property first." };
        if (space.group && groupHasBuildings(state, space.group)) return { ok: false, error: "Sell all buildings in this colour group first." };
        const value = Math.floor(propertyValue(state, space.id) / 2);
        property.mortgaged = true;
        addPlayerMoney(state, player, value);
        pushEvent(state, {
          type: "mortgage",
          message: `${player.name} mortgaged ${space.name} for $${value}.`,
          playerId: player.id,
          spaceId: space.id,
          amount: value,
        });
        break;
      }

      if (!property.mortgaged) return { ok: false, error: "That property is not mortgaged." };
      const cost = Math.ceil(propertyValue(state, space.id) * 0.55);
      if (getPlayerMoney(state, player) < cost) return { ok: false, error: "Not enough cash to lift this mortgage." };
      addPlayerMoney(state, player, -cost);
      property.mortgaged = false;
      pushEvent(state, {
        type: "unmortgage",
        message: `${player.name} lifted the mortgage on ${space.name} for $${cost}.`,
        playerId: player.id,
        spaceId: space.id,
        amount: cost,
      });
      break;
    }

    case "trade-offer": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (state.trade) return { ok: false, error: "A trade is already pending." };
      if (!canManage(state)) return { ok: false, error: "Finish the pending action first." };
      const target = playerById(state, action.toId);
      if (!target || target.id === player.id) return { ok: false, error: "Choose another player." };
      if (target.bankrupt) return { ok: false, error: "That player is no longer active." };
      const offerCash = Math.max(0, Math.round(action.offerCash));
      const requestCash = Math.max(0, Math.round(action.requestCash));
      if (getPlayerMoney(state, player) < offerCash) return { ok: false, error: "You cannot offer more cash than you hold." };
      if (getPlayerMoney(state, target) < requestCash) return { ok: false, error: "That player cannot afford the cash request." };
      const unique = (values: number[]) => [...new Set(values)];
      const offerProperties = unique(action.offerProperties);
      const requestProperties = unique(action.requestProperties);
      if (offerProperties.length + requestProperties.length + (offerCash + requestCash > 0 ? 1 : 0) === 0) {
        return { ok: false, error: "Add cash or properties to the trade." };
      }
      for (const spaceId of offerProperties) {
        const space = stateSpaceAt(state, spaceId);
        if (!isOwnable(space) || !ownsProperty(state, player.id, spaceId)) return { ok: false, error: `You do not own ${space.name}.` };
        if (propertyOf(state, spaceId).mortgaged) return { ok: false, error: `${space.name} is mortgaged and cannot be traded.` };
        if (space.group && groupHasBuildings(state, space.group)) return { ok: false, error: `Sell buildings in the ${space.name} group first.` };
      }
      for (const spaceId of requestProperties) {
        const space = stateSpaceAt(state, spaceId);
        if (!isOwnable(space) || !ownsProperty(state, target.id, spaceId)) return { ok: false, error: `${target.name} does not own ${space.name}.` };
        if (propertyOf(state, spaceId).mortgaged) return { ok: false, error: `${space.name} is mortgaged and cannot be traded.` };
        if (space.group && groupHasBuildings(state, space.group)) return { ok: false, error: `Sell buildings in the ${space.name} group first.` };
      }
      state.trade = {
        id: `t${eventId()}`,
        fromId: player.id,
        toId: target.id,
        offerCash,
        requestCash,
        offerProperties,
        requestProperties,
        createdAt: ctx.now,
      };
      state.phase = "AWAITING_TRADE";
      pushEvent(state, {
        type: "trade",
        message: `${player.name} proposed a trade to ${target.name}.`,
        playerId: player.id,
      });
      break;
    }

    case "trade-respond": {
      if (!state.trade) return { ok: false, error: "There is no pending trade." };
      if (state.trade.toId !== player.id) return { ok: false, error: "This trade is not addressed to you." };
      const offering = playerById(state, state.trade.fromId);
      if (!offering) return { ok: false, error: "The other player has left." };
      if (action.accept) {
        const offerProperties = state.trade.offerProperties;
        const requestProperties = state.trade.requestProperties;
        const { offerCash, requestCash } = state.trade;
        if (getPlayerMoney(state, offering) < offerCash || getPlayerMoney(state, player) < requestCash) return { ok: false, error: "Cash changed hands — trade is no longer valid." };
        for (const spaceId of offerProperties) {
          if (!ownsProperty(state, offering.id, spaceId)) return { ok: false, error: "Assets changed hands — trade is no longer valid." };
        }
        for (const spaceId of requestProperties) {
          if (!ownsProperty(state, player.id, spaceId)) return { ok: false, error: "Assets changed hands — trade is no longer valid." };
        }
        addPlayerMoney(state, offering, -offerCash);
        addPlayerMoney(state, player, offerCash);
        addPlayerMoney(state, player, -requestCash);
        addPlayerMoney(state, offering, requestCash);
        for (const spaceId of offerProperties) propertyOf(state, spaceId).ownerId = player.id;
        for (const spaceId of requestProperties) propertyOf(state, spaceId).ownerId = offering.id;
        pushEvent(state, {
          type: "trade",
          message: `${offering.name} and ${player.name} completed a trade.`,
          playerId: offering.id,
        });
        state.trade = null;
        state.phase = state.rollAgain ? "AWAITING_ROLL" : "AWAITING_END_TURN";
      } else {
        pushEvent(state, { type: "trade", message: `${player.name} rejected the trade.`, playerId: player.id });
        state.trade = null;
        state.phase = state.rollAgain ? "AWAITING_ROLL" : "AWAITING_END_TURN";
      }
      break;
    }

    case "trade-cancel": {
      if (!state.trade) return { ok: false, error: "There is no pending trade." };
      if (state.trade.fromId !== player.id) return { ok: false, error: "Only the offering player can cancel this trade." };
      state.trade = null;
      state.phase = state.rollAgain ? "AWAITING_ROLL" : "AWAITING_END_TURN";
      pushEvent(state, { type: "trade", message: `${player.name} cancelled the trade.`, playerId: player.id });
      break;
    }

    case "auction-bid": {
      if (state.phase !== "AUCTION" || !state.auction) return { ok: false, error: "No auction is running." };
      if (player.bankrupt) return { ok: false, error: "Bankrupt players cannot bid." };
      const auction = state.auction;
      if (auction.passed.includes(player.id)) return { ok: false, error: "You already passed on this auction." };
      if (action.amount === null) {
        if (auction.currentBidderId === player.id) {
          return { ok: false, error: "You hold the highest bid — wait for rivals or the timer." };
        }
        auction.passed.push(player.id);
        pushEvent(state, { type: "auction", message: `${player.name} passes on ${stateSpaceAt(state, auction.spaceId).name}.`, playerId: player.id });
      } else {
        const amount = Math.round(action.amount);
        const minimum = Math.max(auction.startingBid, auction.currentBid + 10);
        if (amount < minimum) return { ok: false, error: `Bid at least $${minimum}.` };
        if (getPlayerMoney(state, player) < amount) return { ok: false, error: "You cannot bid more than your cash." };
        if (auction.currentBidderId === player.id) return { ok: false, error: "You already hold the highest bid." };
        auction.currentBid = amount;
        auction.currentBidderId = player.id;
        auction.deadline = ctx.now + state.rules.auctionSeconds * 1000;
        pushEvent(state, {
          type: "auction",
          message: `${player.name} bids $${amount} for ${stateSpaceAt(state, auction.spaceId).name}.`,
          playerId: player.id,
          amount,
          spaceId: auction.spaceId,
        });
      }
      const eligible = state.players.filter((entry) => !entry.bankrupt && !auction.passed.includes(entry.id));
      const remainingBidders = eligible.filter((entry) => entry.id !== auction.currentBidderId);
      if (eligible.length === 0 || remainingBidders.length === 0) {
        resolveAuction(state, ctx);
      }
      break;
    }

    case "invest": {
      const turnError = ensureTurn(state, player);
      if (turnError) return turnError;
      if (!state.rules.investmentsEnabled) return { ok: false, error: "Investments are disabled in this mode." };
      if (!canManage(state)) return { ok: false, error: "Finish the pending action first." };
      const offer = state.world.offers.find((entry) => entry.id === action.offerId);
      if (!offer) return { ok: false, error: "That investment is no longer available." };
      if (getPlayerMoney(state, player) < offer.cost) return { ok: false, error: "Not enough cash for that investment." };
      addPlayerMoney(state, player, -offer.cost);
      state.world.offers = state.world.offers.filter((entry) => entry.id !== offer.id);
      state.world.investments.push({
        id: `inv-${eventId()}`,
        playerId: player.id,
        offerId: offer.id,
        name: offer.name,
        category: offer.category,
        cost: offer.cost,
        resolveAtLap: state.world.globalLaps + offer.loops,
        risk: offer.risk,
        baseReturn: offer.baseReturn,
      });
      pushEvent(state, {
        type: "invest",
        message: `${player.name} invested $${offer.cost} in ${offer.name} (matures in ${offer.loops} loops).`,
        playerId: player.id,
        amount: offer.cost,
      });
      break;
    }

    case "disconnect": {
      player.isDisconnected = true;
      player.disconnectedAt = ctx.now;
      pushEvent(state, { type: "system", message: `${player.name} has disconnected.`, playerId: player.id });
      break;
    }

    default: {
      return { ok: false, error: "Unknown action." };
    }
  }

  if (!isFinished(state)) checkVictory(state);
  return { ok: true, state, events: state.events.slice(-6) };
}

function rollDie(ctx: EngineContext): number {
  return Math.floor(ctx.rng() * 6) + 1;
}

/** Used by timers and the AI loop without going through action validation errors. */
export function forceEndTurn(state: GameState, ctx: EngineContext): GameState {
  const next = clone(state);
  next.updatedAt = ctx.now;
  endTurnInternal(next, ctx);
  return next;
}

/** Server timer hook: closes an auction at its deadline without trusting the client. */
export function forceResolveAuction(input: GameState, ctx: EngineContext): GameState {
  const state = clone(input);
  state.updatedAt = ctx.now;
  if (state.phase === "AUCTION" && state.auction) resolveAuction(state, ctx);
  return state;
}


/* ----- Living World hooks (kept here so the world module stays pure) ----- */
function applyWorldRepairs(state: GameState, event: ActiveWorldEvent): void {
  for (const property of state.properties) {
    if (!property.ownerId || property.houses <= 0) continue;
    const owner = playerById(state, property.ownerId);
    if (!owner || owner.bankrupt) continue;
    const bill = property.houses >= 5 ? event.repair!.perHotel : property.houses * event.repair!.perHouse;
    pushEvent(state, {
      type: "world",
      message: `${owner.name} pays $${bill} of ${event.name} repairs on ${stateSpaceAt(state, property.spaceId).name}.`,
      playerId: owner.id,
      amount: bill,
      spaceId: property.spaceId,
    });
    payMoney(state, owner, bill, null, `${event.name} repairs`);
  }
}

configureWorldHooks({ recordEvent: (state, event) => pushEvent(state, event), applyRepairs: applyWorldRepairs });

/** Reconciles the world clock on snapshots created before the Living World existed. */
export function ensureWorld(state: GameState, ctx: EngineContext): GameState {
  if (!state.world) {
    const next = { ...state, world: initialWorld(state.rules) };
    return next;
  }
  syncWorld(state, ctx);
  return state;
}
