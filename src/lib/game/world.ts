import type { ColorGroup, EngineContext, GameRules, GameState, PlayerState } from "./types";

/* ------------------------------------------------------------------ *
 * Living World: deterministic event definitions, scheduling, warnings,
 * economic modifiers and investment offers. Pure functions only.
 * ------------------------------------------------------------------ */

export type EventCategory =
  | "economic"
  | "property"
  | "disaster"
  | "transport"
  | "political"
  | "technology"
  | "trade"
  | "special";

export type EventRarity = "common" | "uncommon" | "rare" | "legendary" | "world-ending";
export type EventDuration = "temporary" | "extended" | "permanent";
export type ModifierTarget = { kind: "all" } | { kind: "group"; group: ColorGroup } | { kind: "railroad" } | { kind: "utility" };

export interface EconomyModifier {
  target: ModifierTarget;
  /** Multipliers (1 = unchanged). */
  rent?: number;
  value?: number;
  buildCost?: number;
  salary?: number;
  tax?: number;
}

export interface WorldEventDefinition {
  id: string;
  name: string;
  category: EventCategory;
  rarity: EventRarity;
  duration: EventDuration;
  /** Duration measured in global laps for temporary/extended events. */
  loops: number;
  icon: string;
  blurb: string;
  description: string;
  modifiers: EconomyModifier[];
  /** Optional one-off repair bill applied on activation. */
  repair?: { perHouse: number; perHotel: number };
}

export const RARITY_WEIGHTS: Record<EventRarity, number> = {
  common: 50,
  uncommon: 25,
  rare: 15,
  legendary: 8,
  "world-ending": 2,
};

export const RARITY_META: Record<EventRarity, { label: string; color: string; ring: string }> = {
  common: { label: "Common", color: "#8ea6c8", ring: "rgba(142,166,200,0.35)" },
  uncommon: { label: "Uncommon", color: "#4ade80", ring: "rgba(74,222,128,0.4)" },
  rare: { label: "Rare", color: "#38bdf8", ring: "rgba(56,189,248,0.45)" },
  legendary: { label: "Legendary", color: "#fbbf24", ring: "rgba(251,191,36,0.5)" },
  "world-ending": { label: "World-ending", color: "#fb7185", ring: "rgba(251,113,133,0.55)" },
};

export const CATEGORY_META: Record<EventCategory, { label: string; icon: string }> = {
  economic: { label: "Economy", icon: "📈" },
  property: { label: "Property market", icon: "🏙️" },
  disaster: { label: "Natural disaster", icon: "🌪️" },
  transport: { label: "Transport", icon: "🚄" },
  political: { label: "Politics", icon: "🏛️" },
  technology: { label: "Technology", icon: "🛰️" },
  trade: { label: "Global trade", icon: "🚢" },
  special: { label: "Special", icon: "✨" },
};

const all = (fields: Omit<EconomyModifier, "target">): EconomyModifier => ({ target: { kind: "all" }, ...fields });
const group = (color: ColorGroup, fields: Omit<EconomyModifier, "target">): EconomyModifier => ({
  target: { kind: "group", group: color },
  ...fields,
});

/** 30 original events across the eight categories. */
export const EVENT_DEFINITIONS: readonly WorldEventDefinition[] = [
  // --- Economic ---
  {
    id: "w-econ-boom", name: "Meridian Boom", category: "economic", rarity: "common", duration: "temporary", loops: 5,
    icon: "📈", blurb: "Capital floods into the district grid.",
    description: "Record investment lifts rents across the whole board while the boom lasts.",
    modifiers: [all({ rent: 1.25, value: 1.1, salary: 1 })],
  },
  {
    id: "w-econ-recession", name: "Slate Recession", category: "economic", rarity: "uncommon", duration: "extended", loops: 10,
    icon: "📉", blurb: "Spending contracts and tenants renegotiate.",
    description: "Rents soften and property valuations dip until the cycle turns.",
    modifiers: [all({ rent: 0.75, value: 0.85 })],
  },
  {
    id: "w-econ-inflation", name: "Inflation Spiral", category: "economic", rarity: "common", duration: "temporary", loops: 5,
    icon: "🎈", blurb: "Prices climb faster than wages.",
    description: "Salaries rise with rents, but taxes are indexed to the new price level.",
    modifiers: [all({ rent: 1.15, salary: 1.25, tax: 1.3 })],
  },
  {
    id: "w-econ-deflation", name: "Deflation Window", category: "economic", rarity: "rare", duration: "temporary", loops: 5,
    icon: "🧊", blurb: "Cash becomes king as prices slide.",
    description: "Rents and taxes fall sharply; valuations hold steady.",
    modifiers: [all({ rent: 0.8, tax: 0.6, value: 1 })],
  },
  {
    id: "w-econ-banking", name: "Banking Crisis", category: "economic", rarity: "legendary", duration: "temporary", loops: 5,
    icon: "🏦", blurb: "Lenders pull credit lines overnight.",
    description: "Rents collapse, construction becomes expensive and levies spike as the treasury recapitalises the banks.",
    modifiers: [all({ rent: 0.7, buildCost: 1.35, tax: 1.4 })],
  },
  {
    id: "w-econ-wealth", name: "Sovereign Wealth Surplus", category: "economic", rarity: "rare", duration: "extended", loops: 10,
    icon: "💰", blurb: "A surplus dividend reaches every pass of the Start Gate.",
    description: "Salaries rise substantially while rents drift upward with demand.",
    modifiers: [all({ salary: 1.6, rent: 1.1 })],
  },
  // --- Property market ---
  {
    id: "w-prop-housing", name: "Housing Boom", category: "property", rarity: "common", duration: "temporary", loops: 5,
    icon: "🏘️", blurb: "Buyers queue around the block.",
    description: "City rent rolls rise and construction costs creep up with demand.",
    modifiers: [group("orange", { rent: 1.35, value: 1.2 }), group("red", { rent: 1.3, value: 1.15 }), all({ buildCost: 1.1 })],
  },
  {
    id: "w-prop-crash", name: "Property Crash", category: "property", rarity: "uncommon", duration: "extended", loops: 10,
    icon: "🏚️", blurb: "Valuations reset across the board.",
    description: "All valuations fall a quarter and premium districts lose rental power.",
    modifiers: [all({ rent: 0.8, value: 0.75 }), group("blue", { rent: 0.7 }), group("green", { rent: 0.75 })],
  },
  {
    id: "w-prop-luxury", name: "Luxury District Expansion", category: "property", rarity: "rare", duration: "extended", loops: 10,
    icon: "💎", blurb: "The crown district becomes the address to own.",
    description: "Blue and green properties command extraordinary rents and values.",
    modifiers: [group("blue", { rent: 1.6, value: 1.35 }), group("green", { rent: 1.4, value: 1.2 })],
  },
  {
    id: "w-prop-strike", name: "Construction Strike", category: "property", rarity: "uncommon", duration: "temporary", loops: 5,
    icon: "🧱", blurb: "Cranes stand idle for a full cycle.",
    description: "Building costs surge; developed districts keep collecting elevated rents.",
    modifiers: [all({ buildCost: 1.6, rent: 1.1 })],
  },
  {
    id: "w-prop-redevelop", name: "Urban Redevelopment", category: "property", rarity: "legendary", duration: "permanent", loops: 0,
    icon: "🌉", blurb: "The old harbour belt is rebuilt from scratch.",
    description: "For the rest of the match, sky and pink districts collect richer rents and build more cheaply.",
    modifiers: [group("sky", { rent: 1.45, value: 1.3, buildCost: 0.8 }), group("pink", { rent: 1.35, value: 1.25, buildCost: 0.85 })],
  },
  {
    id: "w-prop-commercial", name: "Commercial Property Boom", category: "property", rarity: "common", duration: "temporary", loops: 5,
    icon: "🏢", blurb: "Office demand tightens every downtown block.",
    description: "Red and orange district rents jump while transit cargo volumes rise.",
    modifiers: [group("red", { rent: 1.25, value: 1.15 }), group("orange", { rent: 1.25, value: 1.15 }), { target: { kind: "railroad" }, rent: 1.2 }],
  },
  // --- Disasters ---
  {
    id: "w-dis-hurricane", name: "Hurricane Veyra", category: "disaster", rarity: "common", duration: "temporary", loops: 5,
    icon: "🌀", blurb: "A coastal storm makes landfall.",
    description: "Coastal rents fall for a cycle and owners pay for storm repairs.",
    modifiers: [group("sky", { rent: 0.55, value: 0.95 }), group("blue", { rent: 0.7 })],
    repair: { perHouse: 20, perHotel: 60 },
  },
  {
    id: "w-dis-earthquake", name: "Tremor of Arden", category: "disaster", rarity: "uncommon", duration: "temporary", loops: 5,
    icon: "🌋", blurb: "An earthquake rattles the old city core.",
    description: "Brown and pink rents plunge while reconstruction costs rise board-wide.",
    modifiers: [group("brown", { rent: 0.5 }), group("pink", { rent: 0.65 }), all({ buildCost: 1.25 })],
    repair: { perHouse: 30, perHotel: 90 },
  },
  {
    id: "w-dis-flood", name: "Delta Flooding", category: "disaster", rarity: "uncommon", duration: "temporary", loops: 5,
    icon: "🌊", blurb: "River defences are overwhelmed.",
    description: "Green and sky rents fall; utility repairs are billed on activation.",
    modifiers: [group("green", { rent: 0.65 }), group("sky", { rent: 0.75 })],
    repair: { perHouse: 15, perHotel: 45 },
  },
  {
    id: "w-dis-winter", name: "Severe Winter", category: "disaster", rarity: "common", duration: "temporary", loops: 5,
    icon: "❄️", blurb: "A brutal cold snap strains utilities.",
    description: "Utility income jumps with heating demand; everyone pays a heating surcharge on taxes.",
    modifiers: [{ target: { kind: "utility" }, rent: 1.8 }, all({ tax: 1.15 })],
    repair: { perHouse: 10, perHotel: 30 },
  },
  {
    id: "w-dis-drought", name: "Long Drought", category: "disaster", rarity: "rare", duration: "temporary", loops: 5,
    icon: "🌵", blurb: "Reservoirs drop to historic lows.",
    description: "Utility income rises while yellow district rents wither.",
    modifiers: [{ target: { kind: "utility" }, rent: 1.6 }, group("yellow", { rent: 0.7 })],
  },
  // --- Transport ---
  {
    id: "w-trail-expansion", name: "Railway Expansion Act", category: "transport", rarity: "common", duration: "extended", loops: 10,
    icon: "🚄", blurb: "New track links every terminus.",
    description: "Railroad rents rise for the whole expansion programme.",
    modifiers: [{ target: { kind: "railroad" }, rent: 1.7, value: 1.3 }],
  },
  {
    id: "w-tral-fuel", name: "Fuel Crisis", category: "transport", rarity: "uncommon", duration: "temporary", loops: 5,
    icon: "⛽", blurb: "Fuel prices double in a week.",
    description: "Rail and utility income fall while travel taxes climb.",
    modifiers: [{ target: { kind: "railroad" }, rent: 0.7 }, { target: { kind: "utility" }, rent: 0.85 }, all({ tax: 1.2 })],
  },
  {
    id: "w-track-travel", name: "Global Travel Boom", category: "transport", rarity: "rare", duration: "temporary", loops: 5,
    icon: "✈️", blurb: "Every terminal is fully booked.",
    description: "Rail and utility rents surge with passenger and power demand.",
    modifiers: [{ target: { kind: "railroad" }, rent: 2 }, { target: { kind: "utility" }, rent: 1.4 }],
  },
  {
    id: "w-trainfra", name: "Infrastructure Investment", category: "transport", rarity: "legendary", duration: "permanent", loops: 0,
    icon: "🏗️", blurb: "A generational transit programme begins.",
    description: "Rail and utility rents are permanently stronger, and salaries rise modestly.",
    modifiers: [{ target: { kind: "railroad" }, rent: 1.8, value: 1.4 }, { target: { kind: "utility" }, rent: 1.5, value: 1.3 }, all({ salary: 1.1 })],
  },
  // --- Political ---
  {
    id: "w-pol-tax", name: "Wealth Tax Motion", category: "political", rarity: "common", duration: "temporary", loops: 5,
    icon: "🏛️", blurb: "The assembly passes an emergency levy.",
    description: "All taxes and levies increase for a cycle.",
    modifiers: [all({ tax: 1.75 })],
  },
  {
    id: "w-pol-dereg", name: "Deregulation Wave", category: "political", rarity: "uncommon", duration: "extended", loops: 10,
    icon: "📜", blurb: "Planning rules are torn up.",
    description: "Building costs fall and rents rise as supply expands.",
    modifiers: [all({ buildCost: 0.7, rent: 1.15 })],
  },
  {
    id: "w-pol-subsidy", name: "Construction Subsidies", category: "political", rarity: "common", duration: "temporary", loops: 5,
    icon: "🧾", blurb: "Grants cover part of every build.",
    description: "Construction is much cheaper while the subsidy window is open.",
    modifiers: [all({ buildCost: 0.55 })],
  },
  {
    id: "w-pol-newgov", name: "New Government", category: "political", rarity: "rare", duration: "extended", loops: 10,
    icon: "🗳️", blurb: "A reform coalition takes office.",
    description: "Taxes fall sharply and public salaries improve.",
    modifiers: [all({ tax: 0.6, salary: 1.2 })],
  },
  // --- Technology ---
  {
    id: "w-tech-ai", name: "Artificial Intelligence Revolution", category: "technology", rarity: "rare", duration: "extended", loops: 10,
    icon: "🤖", blurb: "Automation rewrites the service economy.",
    description: "Office and sky districts boom; utilities earn more from data demand.",
    modifiers: [group("sky", { rent: 1.45, value: 1.25 }), group("red", { rent: 1.25, value: 1.15 }), { target: { kind: "utility" }, rent: 1.3 }],
  },
  {
    id: "w-tech-outage", name: "Grid Outage", category: "technology", rarity: "uncommon", duration: "temporary", loops: 5,
    icon: "🔌", blurb: "A cascading failure darkens the grid.",
    description: "Utility income collapses and repair crews are billed.",
    modifiers: [{ target: { kind: "utility" }, rent: 0.4 }],
    repair: { perHouse: 10, perHotel: 25 },
  },
  {
    id: "w-tech-utility", name: "Utility Modernisation", category: "technology", rarity: "legendary", duration: "permanent", loops: 0,
    icon: "⚡", blurb: "The grid is rebuilt for a century of demand.",
    description: "Utility rents and values are permanently upgraded.",
    modifiers: [{ target: { kind: "utility" }, rent: 2.2, value: 1.6 }],
  },
  // --- Global trade ---
  {
    id: "w-trade-war", name: "Trade War", category: "trade", rarity: "uncommon", duration: "temporary", loops: 5,
    icon: "⚔️", blurb: "Tariffs land on every border.",
    description: "Construction costs jump, rents soften and taxes rise.",
    modifiers: [all({ buildCost: 1.3, rent: 0.85, tax: 1.15 })],
  },
  {
    id: "w-trade-open", name: "Open Borders Accord", category: "trade", rarity: "rare", duration: "extended", loops: 10,
    icon: "🚢", blurb: "A historic free-trade agreement is signed.",
    description: "Rents and salaries rise together as shipping volumes explode.",
    modifiers: [all({ rent: 1.2, salary: 1.3 }), { target: { kind: "railroad" }, rent: 1.3 }],
  },
  {
    id: "w-trade-shortage", name: "Supply Shortage", category: "trade", rarity: "uncommon", duration: "temporary", loops: 5,
    icon: "📦", blurb: "Container ships queue for weeks.",
    description: "Building costs spike while industrial districts keep earning.",
    modifiers: [all({ buildCost: 1.5 }), group("orange", { rent: 1.25 }), group("brown", { rent: 1.2 })],
  },
  // --- Special ---
  {
    id: "w-spe-gold", name: "Gold Rush", category: "special", rarity: "legendary", duration: "temporary", loops: 5,
    icon: "🥇", blurb: "A strike is confirmed on the eastern ridge.",
    description: "Every salary and rent payment is boosted while the rush lasts.",
    modifiers: [all({ rent: 1.5, salary: 2 })],
  },
  {
    id: "w-spe-expo", name: "World Expo", category: "special", rarity: "rare", duration: "temporary", loops: 5,
    icon: "🎡", blurb: "The city hosts the global expo.",
    description: "Pink and yellow districts enjoy a visitor-driven surge; taxes dip.",
    modifiers: [group("pink", { rent: 1.4, value: 1.2 }), group("yellow", { rent: 1.4, value: 1.2 }), all({ tax: 0.7 })],
  },
  {
    id: "w-spe-meteor", name: "Meteor Discovery", category: "special", rarity: "legendary", duration: "permanent", loops: 0,
    icon: "☄️", blurb: "An impact site is found under the blue district.",
    description: "Blue district values and rents are permanently elevated.",
    modifiers: [group("blue", { rent: 1.55, value: 1.5 }), all({ buildCost: 1.05 })],
  },
  {
    id: "w-spe-pandemic", name: "Global Pandemic", category: "special", rarity: "world-ending", duration: "extended", loops: 10,
    icon: "🦠", blurb: "Borders close without warning.",
    description: "Rents fall across the board, travel collapses and taxes rise to fund recovery.",
    modifiers: [all({ rent: 0.6, value: 0.8, tax: 1.5 }), { target: { kind: "railroad" }, rent: 0.5 }],
  },
  {
    id: "w-spe-summit", name: "International Investment Summit", category: "special", rarity: "rare", duration: "temporary", loops: 5,
    icon: "🤝", blurb: "Sovereign funds tour the board.",
    description: "Valuations rise everywhere and construction is cheaper during the summit.",
    modifiers: [all({ value: 1.3, buildCost: 0.85, rent: 1.1 })],
  },
  {
    id: "w-spe-charity", name: "Global Charity Initiative", category: "special", rarity: "common", duration: "temporary", loops: 5,
    icon: "❤️", blurb: "The board pledges a shared reconstruction fund.",
    description: "Taxes fall and salaries rise while the initiative runs.",
    modifiers: [all({ tax: 0.5, salary: 1.3 })],
  },
  {
    id: "w-spe-discovery", name: "Historic Economic Discovery", category: "special", rarity: "world-ending", duration: "permanent", loops: 0,
    icon: "🔭", blurb: "A new economic model rewrites the rulebook.",
    description: "For the remainder of the match every rent on the board is permanently stronger.",
    modifiers: [all({ rent: 1.35, value: 1.25, salary: 1.2 })],
  },
];

export const EVENT_BY_ID: Record<string, WorldEventDefinition> = Object.fromEntries(
  EVENT_DEFINITIONS.map((definition) => [definition.id, definition]),
);

/* ------------------------------------------------------------------ *
 * State shapes
 * ------------------------------------------------------------------ */

export interface ActiveWorldEvent {
  instanceId: string;
  eventId: string;
  name: string;
  category: EventCategory;
  rarity: EventRarity;
  duration: EventDuration;
  icon: string;
  description: string;
  modifiers: EconomyModifier[];
  activatedAtLap: number;
  expiresAtLap: number | null;
  repair?: { perHouse: number; perHotel: number };
}

export interface WorldWarning {
  category: EventCategory;
  direction: string;
  districts: string[];
  activatesAtLap: number;
  rarityExpectation: EventRarity;
}

export interface WorldHistoryEntry {
  instanceId: string;
  eventId: string;
  name: string;
  category: EventCategory;
  rarity: EventRarity;
  icon: string;
  description: string;
  activatedAtLap: number;
  expiresAtLap: number | null;
  endedAtLap: number | null;
}

export interface InvestmentOffer {
  id: string;
  name: string;
  category: EventCategory;
  cost: number;
  loops: number;
  baseReturn: number;
  risk: "low" | "medium" | "high";
  description: string;
}

export interface ActiveInvestment {
  id: string;
  playerId: string;
  offerId: string;
  name: string;
  category: EventCategory;
  cost: number;
  resolveAtLap: number;
  risk: "low" | "medium" | "high";
  baseReturn: number;
}

export interface ResolvedInvestment {
  id: string;
  playerId: string;
  name: string;
  cost: number;
  payout: number;
  profit: number;
  resolvedAtLap: number;
}

export interface WorldState {
  enabled: boolean;
  chaos: boolean;
  globalLaps: number;
  eventsTriggered: number;
  nextEventLap: number;
  active: ActiveWorldEvent[];
  pending: { event: ActiveWorldEvent; reveal: WorldWarning } | null;
  history: WorldHistoryEntry[];
  offers: InvestmentOffer[];
  investments: ActiveInvestment[];
  resolved: ResolvedInvestment[];
  offersGeneratedAtLap: number;
}

/* ------------------------------------------------------------------ *
 * Modifier aggregation — deterministic and clamped for fairness
 * ------------------------------------------------------------------ */

export interface SpaceModifiers {
  rent: number;
  value: number;
  buildCost: number;
  salary: number;
  tax: number;
  events: string[];
}

const CLAMP = { rent: [0.5, 2.4] as const, value: [0.6, 1.8] as const, buildCost: [0.5, 1.8] as const, salary: [1, 2.2] as const, tax: [0.4, 2] as const };

function clamp(value: number, range: readonly [number, number]): number {
  return Math.min(range[1], Math.max(range[0], value));
}

function targetMatches(modifier: ModifierTarget, group: ColorGroup | undefined, type: string): boolean {
  if (modifier.kind === "all") return true;
  if (modifier.kind === "group") return Boolean(group) && modifier.group === group;
  if (modifier.kind === "railroad") return type === "railroad";
  return type === "utility";
}

/**
 * Multiplicative stacking across every active event, then clamped. The order of
 * multiplication is irrelevant, so resolution is deterministic for any snapshot.
 */
export function spaceModifiers(state: GameState, group: ColorGroup | undefined, type: string): SpaceModifiers {
  const result: SpaceModifiers = { rent: 1, value: 1, buildCost: 1, salary: 1, tax: 1, events: [] };
  for (const event of state.world.active) {
    let touched = false;
    for (const modifier of event.modifiers) {
      if (!targetMatches(modifier.target, group, type)) continue;
      result.rent *= modifier.rent ?? 1;
      result.value *= modifier.value ?? 1;
      result.buildCost *= modifier.buildCost ?? 1;
      result.salary *= modifier.salary ?? 1;
      result.tax *= modifier.tax ?? 1;
      touched = true;
    }
    if (touched) result.events.push(event.name);
  }
  result.rent = clamp(result.rent, CLAMP.rent);
  result.value = clamp(result.value, CLAMP.value);
  result.buildCost = clamp(result.buildCost, CLAMP.buildCost);
  result.salary = clamp(result.salary, CLAMP.salary);
  result.tax = clamp(result.tax, CLAMP.tax);
  return result;
}

export function globalModifiers(state: GameState): { salary: number; tax: number } {
  const result = spaceModifiers(state, undefined, "none");
  return { salary: clamp(result.salary, CLAMP.salary), tax: clamp(result.tax, CLAMP.tax) };
}

export function districtLabel(group: ColorGroup): string {
  const labels: Record<ColorGroup, string> = {
    brown: "Brown quarter",
    sky: "Sky harbour",
    pink: "Pink district",
    orange: "Orange works",
    red: "Red exchange",
    yellow: "Yellow gardens",
    green: "Green terraces",
    blue: "Blue crown",
  };
  return labels[group];
}

function describeDirection(event: WorldEventDefinition): string {
  const rent = event.modifiers.reduce((value, modifier) => value * (modifier.rent ?? 1), 1);
  const build = event.modifiers.reduce((value, modifier) => value * (modifier.buildCost ?? 1), 1);
  const salary = event.modifiers.reduce((value, modifier) => value * (modifier.salary ?? 1), 1);
  const parts: string[] = [];
  if (rent > 1.02) parts.push("rental income rising");
  else if (rent < 0.98) parts.push("rental income falling");
  if (build > 1.02) parts.push("construction costs rising");
  else if (build < 0.98) parts.push("construction costs falling");
  if (salary > 1.02) parts.push("salaries improving");
  if (parts.length === 0) parts.push("market conditions shifting");
  return parts.join(" · ");
}

function revealDistricts(event: WorldEventDefinition): string[] {
  const labels = new Set<string>();
  for (const modifier of event.modifiers) {
    if (modifier.target.kind === "group") labels.add(districtLabel(modifier.target.group));
    if (modifier.target.kind === "railroad") labels.add("Rail network");
    if (modifier.target.kind === "utility") labels.add("Utilities grid");
  }
  return labels.size > 0 ? [...labels] : ["Whole board"];
}

function toActive(event: WorldEventDefinition, instanceId: string, lap: number): ActiveWorldEvent {
  return {
    instanceId,
    eventId: event.id,
    name: event.name,
    category: event.category,
    rarity: event.rarity,
    duration: event.duration,
    icon: event.icon,
    description: event.description,
    modifiers: event.modifiers.map((modifier) => ({ ...modifier })),
    activatedAtLap: lap,
    expiresAtLap: event.duration === "permanent" ? null : lap + Math.max(1, event.loops),
    ...(event.repair ? { repair: event.repair } : {}),
  };
}

/* ------------------------------------------------------------------ *
 * Scheduling
 * ------------------------------------------------------------------ */

export function eventFrequency(rules: GameRules): number {
  return Math.max(1, Math.round(rules.eventFrequencyLoops));
}

export function warningLead(rules: GameRules): number {
  // Warn two global laps ahead in standard play, one lap ahead in chaos mode.
  return Math.max(1, Math.floor(eventFrequency(rules) / 2));
}

function weightedRarity(rng: () => number): EventRarity {
  const entries = Object.entries(RARITY_WEIGHTS) as [EventRarity, number][];
  const total = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
  if (total <= 0) return "common";
  let roll = rng() * total;
  for (const [rarity, weight] of entries) {
    roll -= Math.max(0, weight);
    if (roll <= 0) return rarity;
  }
  return entries[entries.length - 1][0];
}

/** Weighted rarity roll, then uniform pick inside that rarity tier. */
export function pickEvent(rng: () => number): WorldEventDefinition {
  const rarity = weightedRarity(rng);
  const pool = EVENT_DEFINITIONS.filter((event) => event.rarity === rarity);
  const tier = pool.length > 0 ? pool : EVENT_DEFINITIONS.filter((event) => event.rarity === "common");
  return tier[Math.min(tier.length - 1, Math.floor(rng() * tier.length))];
}

export function initialWorld(rules: GameRules): WorldState {
  return {
    enabled: rules.worldEventsEnabled,
    chaos: rules.eventFrequencyLoops <= 3,
    globalLaps: 0,
    eventsTriggered: 0,
    nextEventLap: Math.max(1, rules.eventFrequencyLoops),
    active: [],
    pending: null,
    history: [],
    offers: [],
    investments: [],
    resolved: [],
    offersGeneratedAtLap: -1,
  };
}

const INVESTMENT_LIBRARY: Omit<InvestmentOffer, "id">[] = [
  { name: "Harbour Link Bridge", category: "transport", cost: 250, loops: 6, baseReturn: 1.5, risk: "low", description: "A toll bridge linking the harbour belt. Steady returns, low volatility." },
  { name: "Riverside Housing Fund", category: "property", cost: 400, loops: 8, baseReturn: 1.85, risk: "medium", description: "Medium-risk residential development across the pink district." },
  { name: "Aurora Labs Ventures", category: "technology", cost: 350, loops: 7, baseReturn: 2.1, risk: "high", description: "High-risk research capital. Thrives in technology booms." },
  { name: "Terminal Rail Upgrade", category: "transport", cost: 300, loops: 6, baseReturn: 1.65, risk: "medium", description: "Freight capacity for the entire rail network." },
  { name: "Grid Storage Project", category: "technology", cost: 320, loops: 7, baseReturn: 1.75, risk: "low", description: "Battery storage for peak demand; resilient to most shocks." },
  { name: "Expo District Lease", category: "special", cost: 450, loops: 9, baseReturn: 2.3, risk: "high", description: "A speculative lease on the expo grounds. Huge upside, real downside." },
];

export function generateOffers(world: WorldState, rng: () => number): InvestmentOffer[] {
  const pool = [...INVESTMENT_LIBRARY];
  const offers: InvestmentOffer[] = [];
  for (let index = 0; index < 3 && pool.length > 0; index += 1) {
    const pick = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    const [entry] = pool.splice(pick, 1);
    offers.push({ ...entry, id: `inv-${world.offersGeneratedAtLap}-${index}-${entry.cost}` });
  }
  return offers;
}

/** Event categories that boost an investment's payout. */
function categoryBoost(category: EventCategory, active: ActiveWorldEvent[]): number {
  let boost = 0;
  for (const event of active) {
    if (event.category === category) boost += 0.25;
    if (category === "technology" && event.category === "technology") boost += 0.1;
    if (category === "property" && ["economic", "property"].includes(event.category)) boost += 0.1;
    if (category === "transport" && event.category === "transport") boost += 0.15;
  }
  return Math.min(0.8, boost);
}

function resolveInvestments(state: GameState, ctx: EngineContext): void {
  const due = state.world.investments.filter((investment) => investment.resolveAtLap <= state.world.globalLaps);
  if (due.length === 0) return;
  state.world.investments = state.world.investments.filter((investment) => investment.resolveAtLap > state.world.globalLaps);
  for (const investment of due) {
    const player = state.players.find((entry) => entry.id === investment.playerId);
    if (!player || player.bankrupt) continue;
    const volatility = investment.risk === "high" ? 0.5 : investment.risk === "medium" ? 0.28 : 0.12;
    const swing = (ctx.rng() - 0.5) * 2 * volatility;
    const factor = Math.max(0.25, Math.min(3, investment.baseReturn * (1 + categoryBoost(investment.category, state.world.active)) * (1 + swing)));
    const payout = Math.round(investment.cost * factor);
    creditPlayer(player, payout);
    state.world.resolved.push({
      id: investment.id,
      playerId: player.id,
      name: investment.name,
      cost: investment.cost,
      payout,
      profit: payout - investment.cost,
      resolvedAtLap: state.world.globalLaps,
    });
    recordEvent(state, {
      type: "world",
      message: `${player.name}'s ${investment.name} matures: paid back $${payout} on a $${investment.cost} stake.`,
      playerId: player.id,
      amount: payout,
    });
  }
  if (state.world.resolved.length > 24) state.world.resolved = state.world.resolved.slice(-24);
}

function creditPlayer(player: PlayerState, amount: number): void {
  player.money += Math.max(0, Math.round(amount));
}

type EventSink = {
  type: "system" | "world" | "invest";
  message: string;
  playerId?: string;
  amount?: number;
};

/** Injected by the engine to avoid a circular import. */
let recordEvent: (state: GameState, event: EventSink) => void = () => {};
let applyRepairs: (state: GameState, event: ActiveWorldEvent) => void = () => {};

export function configureWorldHooks(hooks: {
  recordEvent: (state: GameState, event: EventSink) => void;
  applyRepairs: (state: GameState, event: ActiveWorldEvent) => void;
}): void {
  recordEvent = hooks.recordEvent;
  applyRepairs = hooks.applyRepairs;
}

function activateEvent(state: GameState, event: ActiveWorldEvent): void {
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
  state.world.eventsTriggered += 1;
  state.world.nextEventLap = eventFrequency(state.rules) * (state.world.eventsTriggered + 1);
  recordEvent(state, {
    type: "world",
    message: `World event — ${event.name} (${RARITY_META[event.rarity].label}). ${event.description}`,
  });
  if (event.repair) applyRepairs(state, event);
}

let instanceCounter = 0;
function nextInstanceId(state: GameState): string {
  instanceCounter += 1;
  return `w${state.world.eventsTriggered + 1}-${state.world.globalLaps}-${instanceCounter.toString(36)}`;
}

/**
 * Reconciles the world after laps advance or a snapshot is loaded:
 * 1. expire finished events, 2. resolve investments, 3. activate a warned event,
 * 4. queue a new warning, 5. refresh investment offers on era changes.
 */
export function syncWorld(state: GameState, ctx: EngineContext): void {
  const world = state.world;
  if (!world.enabled) return;

  const expired = world.active.filter((event) => event.expiresAtLap !== null && world.globalLaps >= event.expiresAtLap);
  if (expired.length > 0) {
    world.active = world.active.filter((event) => !expired.some((entry) => entry.instanceId === event.instanceId));
    for (const event of expired) {
      const entry = world.history.find((item) => item.instanceId === event.instanceId);
      if (entry) entry.endedAtLap = world.globalLaps;
      recordEvent(state, { type: "world", message: `${event.name} has ended after ${event.expiresAtLap! - event.activatedAtLap} loops.` });
    }
  }

  resolveInvestments(state, ctx);

  if (world.pending && world.globalLaps >= world.pending.reveal.activatesAtLap) {
    const event = world.pending.event;
    world.pending = null;
    activateEvent(state, {
      ...event,
      activatedAtLap: world.globalLaps,
      expiresAtLap: event.duration === "permanent" ? null : world.globalLaps + Math.max(1, event.duration === "temporary" ? 5 : 10),
    });
  }

  // Catch-up path: a lap jump (or a restored snapshot) may skip the warning
  // window entirely. The event activates immediately at the current lap.
  if (!world.pending && world.globalLaps >= world.nextEventLap) {
    const definition = pickEvent(ctx.rng);
    const event = toActive(definition, nextInstanceId(state), world.globalLaps);
    activateEvent(state, event);
  }

  if (!world.pending && world.globalLaps >= world.nextEventLap - warningLead(state.rules) && world.globalLaps < world.nextEventLap) {
    const definition = pickEvent(ctx.rng);
    const event = toActive(definition, nextInstanceId(state), world.nextEventLap);
    world.pending = {
      event,
      reveal: {
        category: definition.category,
        direction: describeDirection(definition),
        districts: revealDistricts(definition),
        activatesAtLap: world.nextEventLap,
        rarityExpectation: definition.rarity,
      },
    };
    recordEvent(state, {
      type: "world",
      message: `Forecast: a ${CATEGORY_META[definition.category].label.toLowerCase()} event is expected in ${world.nextEventLap - world.globalLaps} loops (${revealDistricts(definition).join(", ")}).`,
    });
  }

  const offersStale = world.globalLaps >= world.offersGeneratedAtLap + eventFrequency(state.rules);
  if (state.rules.investmentsEnabled && world.offers.length === 0 && (world.offersGeneratedAtLap < 0 || offersStale)) {
    world.offersGeneratedAtLap = world.globalLaps;
    world.offers = generateOffers(world, ctx.rng);
  }
  if (!state.rules.investmentsEnabled && world.offers.length > 0) world.offers = [];
}

/** Adds laps for a player and advances the global world clock. */
export function addLaps(state: GameState, player: PlayerState, laps: number, ctx: EngineContext): void {
  if (laps <= 0) return;
  player.laps += laps;
  state.world.globalLaps += laps;
  syncWorld(state, ctx);
}

/** Public snapshot: hides the identity of unannounced events. */
export function redactState(state: GameState): GameState {
  if (!state.world.pending) return state;
  const clone = structuredClone(state);
  if (clone.world.pending) {
    const hidden = clone.world.pending.event;
    clone.world.pending = {
      reveal: clone.world.pending.reveal,
      event: {
        ...hidden,
        name: "Unannounced event",
        description: "Details will be revealed when the event activates.",
        icon: "❓",
        eventId: "",
        modifiers: [],
      },
    };
  }
  return clone;
}
