import { z } from "zod";
import type { GameAction, GameMode, GameRules } from "./types";

const spaceId = z.number().int().min(0).max(39);
const cash = z.number().int().min(0).max(1_000_000);

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roll") }),
  z.object({ type: z.literal("buy") }),
  z.object({ type: z.literal("decline") }),
  z.object({ type: z.literal("end-turn") }),
  z.object({ type: z.literal("jail-pay") }),
  z.object({ type: z.literal("jail-card") }),
  z.object({ type: z.literal("build"), spaceId }),
  z.object({ type: z.literal("sell-house"), spaceId }),
  z.object({ type: z.literal("mortgage"), spaceId }),
  z.object({ type: z.literal("unmortgage"), spaceId }),
  z.object({
    type: z.literal("trade-offer"),
    toId: z.string().min(1).max(80),
    offerCash: cash,
    requestCash: cash,
    offerProperties: z.array(spaceId).max(40),
    requestProperties: z.array(spaceId).max(40),
  }),
  z.object({ type: z.literal("trade-respond"), accept: z.boolean() }),
  z.object({ type: z.literal("trade-cancel") }),
  z.object({ type: z.literal("auction-bid"), amount: cash.nullable() }),
  z.object({ type: z.literal("invest"), offerId: z.string().min(1).max(80) }),
  z.object({ type: z.literal("disconnect") }),
]);

export function parseGameAction(payload: unknown): GameAction | null {
  const result = actionSchema.safeParse(payload);
  return result.success ? (result.data as GameAction) : null;
}

export const rulesSchema = z
  .object({
    startingMoney: z.number().int().min(200).max(20_000).optional(),
    goSalary: z.number().int().min(0).max(2_000).optional(),
    salaryOnLandingGo: z.boolean().optional(),
    freeParkingJackpot: z.boolean().optional(),
    auctionsEnabled: z.boolean().optional(),
    rentMultiplier: z.number().min(0.5).max(3).optional(),
    maxHouses: z.number().int().min(1).max(5).optional(),
    jailFine: z.number().int().min(0).max(500).optional(),
    jailTurnsBeforeRelease: z.number().int().min(1).max(5).optional(),
    turnTimerSeconds: z.number().int().min(30).max(600).optional(),
    auctionSeconds: z.number().int().min(10).max(120).optional(),
    bankHouses: z.number().int().min(4).max(64).optional(),
    bankHotels: z.number().int().min(1).max(24).optional(),
    worldEventsEnabled: z.boolean().optional(),
    eventFrequencyLoops: z.number().int().min(2).max(12).optional(),
    investmentsEnabled: z.boolean().optional(),
    boardMap: z.enum(["classic", "world", "death-valley", "lucky-wheel", "world-wonders"]).optional(),
    teamsEnabled: z.boolean().optional(),
    teamCount: z.number().int().min(2).max(4).optional(),
  })
  .partial();

export const modeSchema = z.enum(["classic", "quick", "long", "expanded", "world-chaos"]);
export type ValidatedMode = z.infer<typeof modeSchema>;

export const createRoomSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  mode: modeSchema.optional(),
  maxPlayers: z.number().int().min(2).max(8).optional(),
  isPrivate: z.boolean().optional(),
  rules: rulesSchema.optional(),
});

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
  username: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .regex(/^[A-Za-z0-9_ -]+$/, "Use letters, numbers, spaces, underscores or dashes."),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
});

export function defaultRulesFor(mode: GameMode): GameRules {
  return {
    startingMoney: 1500,
    goSalary: 200,
    salaryOnLandingGo: false,
    freeParkingJackpot: true,
    auctionsEnabled: true,
    rentMultiplier: 1,
    maxHouses: 5,
    jailFine: 50,
    jailTurnsBeforeRelease: 3,
    turnTimerSeconds: mode === "quick" ? 60 : mode === "long" ? 180 : 120,
    auctionSeconds: 25,
    bankHouses: 32,
    bankHotels: 12,
    worldEventsEnabled: true,
    eventFrequencyLoops: mode === "world-chaos" ? 3 : mode === "quick" ? 4 : 5,
    investmentsEnabled: mode === "expanded" || mode === "world-chaos",
    boardMap: "classic",
    teamsEnabled: false,
    teamCount: 2,
  };
}
