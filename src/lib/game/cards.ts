export type CardEffect =
  | { kind: "money"; amount: number }
  | { kind: "move-to"; spaceId: number; collectGo: boolean }
  | { kind: "move-by"; steps: number }
  | { kind: "jail" }
  | { kind: "jail-card" }
  | { kind: "pay-each"; amount: number }
  | { kind: "collect-each"; amount: number }
  | { kind: "repairs"; perHouse: number; perHotel: number };

export interface GameCard {
  id: string;
  title: string;
  text: string;
  effect: CardEffect;
}

export const CHANCE_CARDS: readonly GameCard[] = [
  { id: "ch-1", title: "Skyline Dividend", text: "Collect 150 from the bank.", effect: { kind: "money", amount: 150 } },
  { id: "ch-2", title: "Advance to Start Gate", text: "Move to Start Gate and collect your salary.", effect: { kind: "move-to", spaceId: 0, collectGo: false } },
  { id: "ch-3", title: "Nebula Bypass", text: "Advance to Obsidian Crown (39).", effect: { kind: "move-to", spaceId: 39, collectGo: true } },
  { id: "ch-4", title: "Transit Sprint", text: "Move forward 3 spaces.", effect: { kind: "move-by", steps: 3 } },
  { id: "ch-5", title: "Storm Detour", text: "Move back 3 spaces.", effect: { kind: "move-by", steps: -3 } },
  { id: "ch-6", title: "Permit Violation", text: "Pay 75 to the bank.", effect: { kind: "money", amount: -75 } },
  { id: "ch-7", title: "Court Order", text: "Go directly to Detention.", effect: { kind: "jail" } },
  { id: "ch-8", title: "Legal Reprieve", text: "Keep this card to leave Detention free.", effect: { kind: "jail-card" } },
  { id: "ch-9", title: "Market Rally", text: "Move forward 5 spaces.", effect: { kind: "move-by", steps: 5 } },
  { id: "ch-10", title: "Guild Dinner", text: "Pay each rival 25.", effect: { kind: "pay-each", amount: 25 } },
  { id: "ch-11", title: "Harbor Lease", text: "Advance to Harbor Walk (8).", effect: { kind: "move-to", spaceId: 8, collectGo: true } },
  { id: "ch-12", title: "City Inspection", text: "Pay 40 per house and 115 per hotel.", effect: { kind: "repairs", perHouse: 40, perHotel: 115 } },
];

export const COMMUNITY_CARDS: readonly GameCard[] = [
  { id: "co-1", title: "Community Grant", text: "Collect 100 from the bank.", effect: { kind: "money", amount: 100 } },
  { id: "co-2", title: "Neighbourhood Watch", text: "Collect 25 from every rival.", effect: { kind: "collect-each", amount: 25 } },
  { id: "co-3", title: "Winter Reserve", text: "Pay 50 to the bank.", effect: { kind: "money", amount: -50 } },
  { id: "co-4", title: "Rail Pass", text: "Advance to Union Rail (5).", effect: { kind: "move-to", spaceId: 5, collectGo: true } },
  { id: "co-5", title: "Recreation Day", text: "Advance to Free Park.", effect: { kind: "move-to", spaceId: 20, collectGo: true } },
  { id: "co-6", title: "Audit Notice", text: "Go directly to Detention.", effect: { kind: "jail" } },
  { id: "co-7", title: "Get Out of Detention", text: "Keep this card until you need it.", effect: { kind: "jail-card" } },
  { id: "co-8", title: "Skill Share", text: "Collect 200 from the bank.", effect: { kind: "money", amount: 200 } },
  { id: "co-9", title: "Utility Refund", text: "Collect 45 from the bank.", effect: { kind: "money", amount: 45 } },
  { id: "co-10", title: "Community Fund", text: "Pay 25 to the bank.", effect: { kind: "money", amount: -25 } },
  { id: "co-11", title: "Back to Start", text: "Move to Start Gate and collect your salary.", effect: { kind: "move-to", spaceId: 0, collectGo: false } },
  { id: "co-12", title: "Main Street Grant", text: "Advance to Cedar Lane (1).", effect: { kind: "move-to", spaceId: 1, collectGo: true } },
];

export function drawCard(deck: "chance" | "community", rng: () => number): GameCard {
  const cards = deck === "chance" ? CHANCE_CARDS : COMMUNITY_CARDS;
  return cards[Math.floor(rng() * cards.length)] ?? cards[0];
}
