/**
 * Shared game contracts. These types are the single source of truth for the
 * server-authoritative engine and every client that renders a match.
 */

export type ColorGroup =
  | "brown"
  | "sky"
  | "pink"
  | "orange"
  | "red"
  | "yellow"
  | "green"
  | "blue";

export type SpaceType =
  | "go"
  | "property"
  | "railroad"
  | "utility"
  | "tax"
  | "chance"
  | "community"
  | "jail"
  | "free-parking"
  | "go-to-jail";

export interface BoardSpace {
  id: number;
  name: string;
  short: string;
  type: SpaceType;
  group?: ColorGroup;
  price?: number;
  /** [base, 1 house, 2 houses, 3 houses, 4 houses, hotel] */
  rent?: readonly number[];
  houseCost?: number;
  tax?: number;
}

import type { BoardMapKey } from "./board";

export type GameMode = "classic" | "quick" | "long" | "expanded" | "world-chaos";

export interface GameRules {
  startingMoney: number;
  goSalary: number;
  salaryOnLandingGo: boolean;
  freeParkingJackpot: boolean;
  auctionsEnabled: boolean;
  rentMultiplier: number;
  maxHouses: number;
  jailFine: number;
  jailTurnsBeforeRelease: number;
  turnTimerSeconds: number;
  auctionSeconds: number;
  bankHouses: number;
  bankHotels: number;
  /** Living World configuration. */
  worldEventsEnabled: boolean;
  eventFrequencyLoops: number;
  investmentsEnabled: boolean;
  /** Board map selection. */
  boardMap: BoardMapKey;
  /** Teams configuration. */
  teamsEnabled: boolean;
  teamCount: number;
}

export const BASE_RULES: GameRules = {
  startingMoney: 1500,
  goSalary: 200,
  salaryOnLandingGo: false,
  freeParkingJackpot: true,
  auctionsEnabled: true,
  rentMultiplier: 1,
  maxHouses: 5,
  jailFine: 50,
  jailTurnsBeforeRelease: 3,
  turnTimerSeconds: 120,
  auctionSeconds: 25,
  bankHouses: 32,
  bankHotels: 12,
  worldEventsEnabled: true,
  eventFrequencyLoops: 5,
  investmentsEnabled: false,
  boardMap: "classic",
  teamsEnabled: false,
  teamCount: 2,
};

export const MODE_RULES: Record<GameMode, GameRules> = {
  classic: { ...BASE_RULES },
  quick: {
    ...BASE_RULES,
    startingMoney: 1000,
    goSalary: 150,
    auctionsEnabled: true,
    turnTimerSeconds: 60,
    auctionSeconds: 15,
    eventFrequencyLoops: 4,
  },
  long: {
    ...BASE_RULES,
    startingMoney: 2500,
    goSalary: 300,
    auctionsEnabled: true,
    turnTimerSeconds: 180,
    auctionSeconds: 30,
    eventFrequencyLoops: 6,
  },
  expanded: {
    ...BASE_RULES,
    startingMoney: 2000,
    goSalary: 250,
    investmentsEnabled: true,
    eventFrequencyLoops: 5,
    turnTimerSeconds: 120,
  },
  "world-chaos": {
    ...BASE_RULES,
    startingMoney: 2000,
    goSalary: 250,
    investmentsEnabled: true,
    eventFrequencyLoops: 3,
    rentMultiplier: 1,
    auctionSeconds: 20,
    turnTimerSeconds: 90,
  },
};

export type AiDifficulty = "easy" | "medium" | "hard";

export type GamePhase =
  | "TURN_START"
  | "AWAITING_ROLL"
  | "RESOLVING_TILE"
  | "AWAITING_PURCHASE"
  | "AUCTION"
  | "AWAITING_TRADE"
  | "JAIL_DECISION"
  | "AWAITING_END_TURN"
  | "FINISHED";

export interface PlayerState {
  id: string;
  name: string;
  avatar: string;
  isAi: boolean;
  aiDifficulty?: AiDifficulty;
  money: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailCards: number;
  bankrupt: boolean;
  /** Completed board loops — drives the Living World clock. */
  laps: number;
  order: number;
  /** Team assignment (0-indexed) for teams mode. */
  teamId?: number;
  /** Disconnection tracking. */
  disconnectedAt?: number;
  isDisconnected?: boolean;
  /** Internal flag for disconnect warning event. */
  _disconnectWarned?: boolean;
  /** Internal flag for turn timeout warning. */
  _turnWarned?: boolean;
}

export interface PropertyState {
  spaceId: number;
  ownerId: string | null;
  houses: number;
  mortgaged: boolean;
}

export interface AuctionState {
  spaceId: number;
  currentBid: number;
  currentBidderId: string | null;
  passed: string[];
  deadline: number;
  startingBid: number;
}

export interface TradeOffer {
  id: string;
  fromId: string;
  toId: string;
  offerCash: number;
  requestCash: number;
  offerProperties: number[];
  requestProperties: number[];
  createdAt: number;
}

export interface GameEvent {
  id: string;
  at: number;
  type:
    | "system"
    | "roll"
    | "move"
    | "purchase"
    | "rent"
    | "tax"
    | "card"
    | "jail"
    | "build"
    | "sell"
    | "mortgage"
    | "unmortgage"
    | "auction"
    | "trade"
    | "bankrupt"
    | "victory"
    | "world"
    | "invest"
    | "turn";
  message: string;
  playerId?: string;
  amount?: number;
  spaceId?: number;
  dice?: [number, number];
  from?: number;
  to?: number;
}

export interface TeamState {
  id: number;
  name: string;
  color: string;
  money: number;
  members: string[]; // player ids
}

export interface GameState {
  id: string;
  mode: GameMode;
  rules: GameRules;
  phase: GamePhase;
  players: PlayerState[];
  properties: PropertyState[];
  currentPlayerIndex: number;
  turn: number;
  round: number;
  dice: [number, number] | null;
  lastRoll: [number, number] | null;
  doublesRolled: number;
  rollAgain: boolean;
  pendingPurchase: number | null;
  pendingCard: { deck: "chance" | "community"; title: string; text: string } | null;
  auction: AuctionState | null;
  trade: TradeOffer | null;
  freeParkingPot: number;
  world: import("./world").WorldState;
  events: GameEvent[];
  winnerId: string | null;
  turnDeadline: number;
  createdAt: number;
  updatedAt: number;
  /** Teams mode state. */
  teams: TeamState[];
  currentTeamIndex: number;
}

export type GameAction =
  | { type: "roll" }
  | { type: "buy" }
  | { type: "decline" }
  | { type: "end-turn" }
  | { type: "jail-pay" }
  | { type: "jail-card" }
  | { type: "build"; spaceId: number }
  | { type: "sell-house"; spaceId: number }
  | { type: "mortgage"; spaceId: number }
  | { type: "unmortgage"; spaceId: number }
  | {
      type: "trade-offer";
      toId: string;
      offerCash: number;
      requestCash: number;
      offerProperties: number[];
      requestProperties: number[];
    }
  | { type: "trade-respond"; accept: boolean }
  | { type: "trade-cancel" }
  | { type: "auction-bid"; amount: number | null }
  | { type: "invest"; offerId: string }
  | { type: "disconnect" };

export interface EngineContext {
  now: number;
  /** Cryptographically seeded on the server; deterministic in tests. */
  rng: () => number;
}

export type ActionRejection = { ok: false; error: string };
export type ActionResult = { ok: true; state: GameState; events: GameEvent[] } | ActionRejection;

export interface NewPlayerInput {
  id: string;
  name: string;
  avatar: string;
  isAi?: boolean;
  aiDifficulty?: AiDifficulty;
}
