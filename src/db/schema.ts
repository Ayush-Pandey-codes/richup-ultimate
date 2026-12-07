import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import type { GameRules, GameState } from "@/lib/game/types";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    username: varchar("username", { length: 24 }).notNull(),
    usernameLower: varchar("username_lower", { length: 24 }).notNull(),
    email: varchar("email", { length: 254 }),
    passwordHash: text("password_hash"),
    isGuest: boolean("is_guest").notNull().default(true),
    avatar: varchar("avatar", { length: 16 }).notNull().default("🎲"),
    emailVerified: boolean("email_verified").notNull().default(false),
    verificationToken: text("verification_token"),
    resetToken: text("reset_token"),
    resetTokenExpiresAt: timestamp("reset_token_expires_at", { withTimezone: true }),
    coins: integer("coins").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("users_username_lower_idx").on(table.usernameLower),
    uniqueIndex("users_email_idx").on(table.email),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_idx").on(table.tokenHash),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: varchar("code", { length: 8 }).notNull(),
    name: varchar("name", { length: 60 }).notNull(),
    hostId: uuid("host_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    isPrivate: boolean("is_private").notNull().default(true),
    maxPlayers: integer("max_players").notNull().default(4),
    mode: varchar("mode", { length: 16 }).notNull().default("classic"),
    status: varchar("status", { length: 16 }).notNull().default("waiting"),
    rules: jsonb("rules").$type<GameRules>().notNull(),
    gameId: uuid("game_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("rooms_code_idx").on(table.code),
    index("rooms_status_idx").on(table.status),
  ],
);

export const roomPlayers = pgTable(
  "room_players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 24 }).notNull(),
    avatar: varchar("avatar", { length: 16 }).notNull().default("🎲"),
    seat: integer("seat").notNull(),
    ready: boolean("ready").notNull().default(false),
    isAi: boolean("is_ai").notNull().default(false),
    aiDifficulty: varchar("ai_difficulty", { length: 8 }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("room_players_room_seat_idx").on(table.roomId, table.seat),
    index("room_players_room_idx").on(table.roomId),
  ],
);

export const games = pgTable(
  "games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
    mode: varchar("mode", { length: 16 }).notNull().default("classic"),
    status: varchar("status", { length: 16 }).notNull().default("active"),
    version: integer("version").notNull().default(0),
    state: jsonb("state").$type<GameState>().notNull(),
    winnerId: uuid("winner_id").references(() => users.id, { onDelete: "set null" }),
    winnerName: varchar("winner_name", { length: 24 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("games_status_idx").on(table.status),
    index("games_finished_at_idx").on(table.finishedAt),
  ],
);

export const gamePlayers = pgTable(
  "game_players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: varchar("name", { length: 24 }).notNull(),
    avatar: varchar("avatar", { length: 16 }).notNull(),
    isAi: boolean("is_ai").notNull().default(false),
    seat: integer("seat").notNull().default(0),
    placement: integer("placement"),
    finalMoney: integer("final_money").notNull().default(0),
    bankrupt: boolean("bankrupt").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("game_players_game_idx").on(table.gameId),
    index("game_players_user_idx").on(table.userId),
  ],
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: varchar("name", { length: 24 }).notNull(),
    body: varchar("body", { length: 280 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("chat_messages_game_idx").on(table.gameId, table.createdAt)],
);

export const worldEventLog = pgTable(
  "world_event_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    instanceId: varchar("instance_id", { length: 64 }).notNull(),
    eventId: varchar("event_id", { length: 64 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    category: varchar("category", { length: 24 }).notNull(),
    rarity: varchar("rarity", { length: 24 }).notNull(),
    activatedAtLap: integer("activated_at_lap").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("world_event_log_game_instance_idx").on(table.gameId, table.instanceId),
    index("world_event_log_category_idx").on(table.category),
  ],
);

export const reports = pgTable("reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
  reportedName: varchar("reported_name", { length: 24 }).notNull(),
  gameId: uuid("game_id").references(() => games.id, { onDelete: "set null" }),
  reason: varchar("reason", { length: 280 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CosmeticType = "token" | "board" | "emote";
export type CosmeticRarity = "common" | "rare" | "epic" | "legendary";

export const cosmeticItems = pgTable(
  "cosmetic_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: varchar("type", { length: 16 }).notNull(), // token, board, emote
    key: varchar("key", { length: 64 }).notNull(), // unique identifier like "token_gold_dice"
    name: varchar("name", { length: 64 }).notNull(),
    description: text("description"),
    asset: varchar("asset", { length: 128 }).notNull(), // emoji, image path, or animation key
    rarity: varchar("rarity", { length: 16 }).notNull().default("common"),
    price: integer("price").notNull().default(0), // cost in coins
    isDefault: boolean("is_default").notNull().default(false), // free for everyone
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("cosmetic_items_type_key_idx").on(table.type, table.key),
    index("cosmetic_items_type_idx").on(table.type),
  ],
);

export const userCosmetics = pgTable(
  "user_cosmetics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cosmeticId: uuid("cosmetic_id")
      .notNull()
      .references(() => cosmeticItems.id, { onDelete: "cascade" }),
    acquiredAt: timestamp("acquired_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_cosmetics_user_cosmetic_idx").on(table.userId, table.cosmeticId),
    index("user_cosmetics_user_idx").on(table.userId),
  ],
);

export const userEquipped = pgTable(
  "user_equipped",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 16 }).notNull(), // token, board, emote
    cosmeticId: uuid("cosmetic_id").references(() => cosmeticItems.id, { onDelete: "set null" }),
  },
  (table) => [
    uniqueIndex("user_equipped_user_type_idx").on(table.userId, table.type),
  ],
);

export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: varchar("key", { length: 128 }).notNull(),
    count: integer("count").notNull().default(1),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
    blockedUntil: timestamp("blocked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("rate_limit_buckets_key_idx").on(table.key),
    index("rate_limit_buckets_reset_idx").on(table.resetAt),
  ],
);

export const suspiciousActivity = pgTable(
  "suspicious_activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ip: varchar("ip", { length: 45 }).notNull(),
    userAgent: text("user_agent").notNull(),
    type: varchar("type", { length: 32 }).notNull(),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("suspicious_activity_ip_idx").on(table.ip),
    index("suspicious_activity_created_idx").on(table.createdAt),
    index("suspicious_activity_type_idx").on(table.type),
  ],
);

export const customGames = pgTable(
  "custom_games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 60 }).notNull(),
    description: text("description"),
    rules: jsonb("rules").$type<GameRules>().notNull(),
    boardMap: varchar("board_map", { length: 32 }).notNull().default("classic"),
    isPublic: boolean("is_public").notNull().default(false),
    maxPlayers: integer("max_players").notNull().default(8),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("custom_games_owner_idx").on(table.ownerId),
    index("custom_games_public_idx").on(table.isPublic),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
export type RoomPlayerRow = typeof roomPlayers.$inferSelect;
export type GameRow = typeof games.$inferSelect;
export type CosmeticItemRow = typeof cosmeticItems.$inferSelect;
export type UserCosmeticRow = typeof userCosmetics.$inferSelect;
export type UserEquippedRow = typeof userEquipped.$inferSelect;
export type RateLimitBucketRow = typeof rateLimitBuckets.$inferSelect;
export type SuspiciousActivityRow = typeof suspiciousActivity.$inferSelect;
export type CustomGameRow = typeof customGames.$inferSelect;
