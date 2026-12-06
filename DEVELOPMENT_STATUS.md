# Development status — Richup Ultimate

Last updated: current session. Owner: full-stack build session.

## How to resume

1. Read this file and `TECHNICAL_DECISIONS.md`.
2. `cp .env.example .env`, `npm install`, `npx drizzle-kit push`.
3. `npm run build && npm run start`.
4. `npx vitest run tests/engine.test.ts` for engine regression.
5. Next milestone: see "Remaining work" at the bottom.

## Milestones

### Phase 1 — Foundation ✅
- Inspected the starter repo (Next.js 16 template with Drizzle + Postgres; no prior Richup code).
- Kept the existing DB pool, Drizzle config, Tailwind wiring and health route.
- Added design system (`src/app/globals.css`), root layout, navigation, footer, providers (auth context, toasts, persisted sound settings).
- Added dependencies: framer-motion, lucide-react, zod, zustand, vitest.
- `next typegen`, `tsc --noEmit`, `next build` pass.

### Phase 2 — Game engine ✅
- Original 40-space board (`src/lib/game/board.ts`), original card decks (`cards.ts`), shared contracts (`types.ts`).
- State machine with explicit phases, deterministic RNG injection, action validation, event log.
- Movement/GO salary, purchases, rent (groups, railroads, utilities, houses, hotels), mortgages, building (even rules, bank limits), jail, cards, trades, auctions, forced liquidation, bankruptcy, victory, turn timers.
- 25 engine unit tests in `tests/engine.test.ts` covering creation, movement, rent variants, building, mortgaging, trades, auctions, jail, cards, bankruptcy, victory and AI loop — all passing.

### Phase 3 — Board interface ✅
- 11×11 square board with original tiles, colour stripes, owner indicators, houses/hotels, mortgage badges.
- Spring-animated player tokens positioned over the board; dice, turn indicator, activity feed, player economics, table timer.

### Phase 4 — Complete mechanics ✅
- Purchase/decline, auctions with timers, trade builder + accept/reject/cancel, deed inspector with rent table, build/sell/mortgage/unmortgage, jail panel, card presentation, victory panel.
- All mechanics run through the engine via validated API actions.

### Phase 5 — Multiplayer ✅
- HTTP snapshot transport with server authority: 1.5s game sync, 2.5s room sync, row-locked actions (`FOR UPDATE`), membership checks, versioning.
- Room creation, code join, invite links, ready checks, host settings, AI seats, quick play, public room list, rejoin active match.
- Reconnection: sessions + persisted snapshots; any member can resume by URL or "Rejoin match".
- Integration test: `tests/multiplayer.test.ts` (rooms, seats, start, action persistence, unauthorized rejection, finalisation-safe state).

### Phase 6 — Accounts ✅
- Guest sessions (no signup), registration, guest→account upgrade preserving stats, login/logout, sessions, password hashing, account edit/delete, email verification token pipeline.
- Profiles with games, wins, win rate, earnings, best finish, favourite mode, achievements and match history.

### Phase 7 — Advanced features ✅ (scoped, friends/tournaments still open)
- AI opponents (easy/medium/hard) using validated actions only, including auctions and trade responses.
- Chat with rate limiting, sanitisation, mute, report; leaderboards with period/sort tabs computed from server stats.
- Not shipped: friends list/requests, tournaments, spectator mode, automated moderation queue (documented as remaining).

### Phase 5 — Living World ✅ (this session)
Signature system, fully implemented and tested.
- `src/lib/game/world.ts`: 36 original events across all eight required categories, five rarity tiers with configurable normalized weights (50/25/15/8/2), temporary/extended/permanent durations, forecasts, deterministic activation and expiry.
- **Scheduler definition (explicit):** every player tracks their own `laps`; the world clock is the **sum of all players' completed laps**. Event N activates at global lap `frequency × N` (Classic/Expanded 5, Quick 4, Long 6, World Chaos 3). A forecast is revealed `⌊frequency/2⌋` global laps ahead (2 in Classic) exposing category, likely districts, direction and activation lap — never the event identity. Lap jumps and restored snapshots use a catch-up path that activates the due event immediately without duplicating activations.
- **Economy:** multiplicative modifier stacking per target (board, colour group, rail, utility) across rent, value, build cost, salary and tax, clamped (rent 0.5–2.4×, value 0.6–1.8×, build 0.5–1.8×, salary 1–2.2×, tax 0.4–2×). Rent, GO salary, taxes, build costs, mortgage payouts/buy-backs and net worth all read the world economy.
- **Fairness:** events are global (never player-targeted), disasters only apply repair bills plus temporary income effects (never destroy ownership/development), and payouts route through the existing never-negative-money payment pipeline.
- **Investments (Expanded / World Chaos):** three rotating offers per era, cash deducted atomically, deterministic maturity with risk volatility and event-category boosts, server-only RNG, payouts through validated actions.
- **Persistence:** `world_event_log` table records every activation with unique `(game_id, instance_id)`; snapshots persist the world clock, active events, history, offers and investments; legacy snapshots are upgraded via `ensureWorld` on read.
- **Redaction:** `redactState` strips the identity/modifiers of an unannounced event before any snapshot leaves the server (verified by unit + integration tests).
- **UI:** Living World panel (active events with remaining laps and effect lines, district index, investment offers/active/resolved, event history), forecast banner, cinematic event reveal overlay with reduced-motion support, affected-tile highlighting on the board, sidebar event-log chips, `/world` catalogue page, lobby/room mode and rule controls, onboarding copy on landing/how-to-play, world-event profile stats and achievements.
- **New modes:** Expanded (investments, 5-lap eras) and World Chaos (3-lap eras, 90s turns, investments) across lobby, matchmaking, room settings and validation.

### Phase 8 — Production readiness ✅
- Dockerfile (standalone, non-root, healthcheck), docker-compose with Postgres, `.env.example`, README with deployment docs, security notes, known limitations.
- `DEVELOPMENT_STATUS.md` + `TECHNICAL_DECISIONS.md`.
- Validation: engine tests, typegen, strict TypeScript, production build, healthcheck.

## Files created (high level)
- Engine: `src/lib/game/{types,board,cards,engine,ai,tick,validation}.ts`
- Services: `src/lib/{auth,api,game-service,room-service,stats,client,sound,avatars,errors}.ts`
- DB: `src/db/schema.ts` (users, sessions, rooms, room_players, games, game_players, chat_messages, reports)
- API: `src/app/api/{auth/[action],account,rooms,rooms/join,rooms/[code],matchmaking,games/[id]/state,games/[id]/action,games/[id]/chat,report,health}`
- Pages: `src/app/{page,login,signup,play,room/[code],game/[id],leaderboard,profile,profile/[username],how-to-play}`
- Components: `src/components/{providers,site/nav,site/ui,site/cta,site/board-preview,game/board,profile/profile-view}`
- Tests: `tests/{engine,multiplayer}.test.ts`
- Ops: `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.env.example`, `README.md`, docs.

## Commands executed
`npm install …`, `npx drizzle-kit push`, `npx vitest run`, `npm exec tsc -- --noEmit`, `npx next typegen`, `npm run build`, HTTP smoke tests against the started server.

## Validation results — Living World session
- `npx vitest run` → **49/49 passing** (27 engine, 18 world-event, 4 multiplayer integration).
  - World tests cover: five-lap scheduling, warning windows, per-player + global lap tracking, activation, expiry of temporary vs permanent events, restart recovery without duplicate activation, disabled events, redaction, weighted rarity distribution (4000 deterministic draws), definition integrity across 8 categories, multiplicative stacking/clamping, district targeting, economy integration (rent/salary/tax/value/build), financial integrity across 40 simulated lap events, disaster repair solvency, AI play with events active, and the full investment lifecycle.
- `npm exec tsc -- --noEmit` → success (strict, zero errors).
- `npx next typegen` → success.
- `npm run build` → success.
- `npx drizzle-kit push` → applied `world_event_log` schema.
- `build_and_start` + HTTP smoke tests → see results below.

### Defect found and fixed during this milestone
Live end-to-end play exposed a turn deadlock: `finishTurnAfterResolution` guarded on `state.phase === "AWAITING_PURCHASE"`, which is still set while a purchase is being resolved, so **buying a property (or declining with auctions off) never advanced the turn**. Fixed by keying the guard on `pendingPurchase`/`auction` state and explicitly setting `phase = RESOLVING_TILE` on buy/decline. Two regression tests added (buy advances the turn and permits end-turn; decline with auctions disabled reaches AWAITING_END_TURN). Uncaught previously because the old purchase test asserted ownership and cash but not phase.

### Live multiplayer verification (post-fix, production build on port 3100)
Two guest sessions + world-chaos room, driven through the real HTTP action API:
- match reached turn 31 / round 16 with **6 global laps** (3 per player — matches the sum-of-laps clock definition);
- **2 world events activated and remained active** (Severe Winter — disaster; Housing Boom — property market), next era scheduled at lap 9;
- `world_event_log` insertion path exercised through `persistState`; 4 world entries in the activity feed;
- 1 player investment active, 0 resolved, both balances non-negative ($348 / $957);
- forecast redaction verified by the multiplayer integration test (pending event reads as "Unannounced event" through the client API);
- `/world`, `/`, the game page and `/api/health` all returned 200.

## Validation results (previous session)
- `npx vitest run` → **28/28 passing** (25 engine unit tests, 3 multiplayer integration tests against PostgreSQL).
- `npx next typegen` → success.
- `npm exec tsc -- --noEmit` → success (strict mode, zero errors).
- `npm run build` → success; 21 routes compiled (7 static/dynamic pages + API handlers).
- `build_and_start` → preview built, started and `/api/health` returned `{"ok":true}`.
- End-to-end HTTP smoke test (curl, three guest sessions):
  - guest A created a private room (`AYJJJC`), guest B joined, player two readied, an AI rival was seated, host started the match.
  - game snapshot returned 3 players (2 humans + 1 medium AI), phase `AWAITING_ROLL`.
  - host roll processed server-side: dice `[3,4]`, phase became `AWAITING_END_TURN`, version incremented 1 → 2, no negative balances.
  - outsider session received **403** on the game state; malformed action rejected with **400**.
  - chat send/read round-trip succeeded; markup characters stripped.
  - `/`, `/how-to-play`, `/leaderboard`, `/profile`, `/room/[code]`, `/game/[id]` all returned **200**.
  - `/api/rooms` returned the active-room resume descriptor for the signed-in guest.

## Living World files (this session)
- Created: `src/lib/game/world.ts`, `tests/world.test.ts`, `src/components/game/world-panel.tsx`, `src/app/world/page.tsx`.
- Modified: `src/lib/game/{types,engine,validation,ai}.ts`, `src/lib/game-service.ts`, `src/lib/stats.ts`, `src/db/schema.ts`, `src/app/game/[id]/game-client.tsx`, `src/components/game/board.tsx`, `src/components/profile/profile-view.tsx`, `src/components/site/nav.tsx`, `src/app/{page,how-to-play/page}.tsx`, `src/app/play/lobby-client.tsx`, `src/app/room/[code]/room-client.tsx`, `tests/multiplayer.test.ts`.

## Remaining work (documented, not fake)
1. Socket.IO (or SSE) gateway with Redis adapter for multi-instance fan-out; polling transport is documented (TD-003).
2. Friends list + invitations + recent players; friend-only leaderboard tab.
3. Tournament brackets and spectator mode.
4. Password reset UI + SMTP email delivery.
5. Season rollover automation and division badges.
6. Event-sourced replays and richer post-match analytics.
7. Balance pass on event frequency using real match telemetry.

## Exact next step
Implement the friend graph (`friendships` table + request/accept/remove endpoints + invite-a-friend-in-room flow + friend-only leaderboard tab), then add the optional Socket.IO gateway behind an environment flag using the existing action API contract.
