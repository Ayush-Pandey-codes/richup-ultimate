# Technical decisions — Richup Ultimate

## TD-001: Pure, framework-free game engine
The engine (`src/lib/game/engine.ts`) is a set of pure functions over a JSON-serialisable `GameState`. It has no React, database or network imports, and randomness/time enter through an injected `EngineContext { now, rng }`. This makes rules testable deterministically and guarantees the client can never be the source of truth.

## TD-002: Postgres as the authoritative realtime store
Match snapshots live in `games.state` (JSONB) with a monotonic `version`. Every action runs in a transaction that locks the game row (`SELECT … FOR UPDATE`), re-validates membership from `game_players`, applies the action, ticks timers/AI, then writes the snapshot. This gives serialisable per-match semantics without extra infrastructure and removes duplicate-action and auction race classes.

## TD-003: HTTP snapshot transport instead of Socket.IO (documented alternative)
The master spec prefers Socket.IO, but this environment runs a single managed Next.js process without a persistent custom server. Running Socket.IO inside Next's route layer is unsupported and fragile. The implementation therefore exposes the same semantics through versioned snapshots (`GET /api/games/[id]/state` with server tick) and validated actions (`POST /api/games/[id]/action`), polled at 1.5s/2.5s. All networking—including AI resolution and timers—is server-side. `GameClient.apply()` is the single state sink, so replacing polling with a socket that pushes the same payload requires no engine or UI rule changes. When deploying to a Node host, add Socket.IO + Redis adapter and emit `game:state` after `performGameAction`.

## TD-004: Server-controlled randomness
Dice use `crypto.randomInt` on the server. Clients only send `{type:"roll"}`. Engine tests inject deterministic RNG sequences to assert exact results.

## TD-005: Scrypt sessions instead of a third-party auth framework
Passwords use Node's `scrypt` with per-password salts and `timingSafeEqual`; session tokens are 32 random bytes, stored SHA-256-hashed, delivered in HTTP-only SameSite=Lax cookies (Secure in production). This avoids extra services while meeting the security requirements. Guests are real `users` rows (`is_guest`) with sessions, which enables guest→account upgrade by updating the same row so stats and match seats carry over.

## TD-006: Automatic liquidation before bankruptcy
`payMoney` sells buildings and mortgages deeds automatically when a payer is short. Money can never go negative. If obligations still cannot be met, the player is bankrupt, assets transfer to the creditor (or the bank) and victory is re-evaluated immediately.

## TD-007: AI uses the public action interface
`ai.ts` produces `GameAction` objects and calls the same `applyAction` as humans — no state mutation shortcuts. The AI runs inside the server transaction after each human action and during tick, bounded by a step budget to avoid blocking loops. Difficulty changes economic policy (cash reserves, bid caps, trade thresholds, build willingness), not the rules.

## TD-008: Stats derived from `game_players`, never client-submitted
Statistics and leaderboards are SQL aggregates over finished games joined to game seats. Final placements, winner, final cash and bankruptcy flags are written once in `finalizeGame`, guarded by the game status transition. Rating is deterministic (`1000 + 30×wins + earnings/1000`) so it can be recomputed at any time.

## TD-009: Auctions modelled in state with lazy, server-side timers
Auction state lives in the snapshot (bid, leading bidder, passed list, deadline). Restricting the leading bidder from passing guarantees a winner when all rivals pass; deadlines are resolved by `tickGame` on the next server interaction, so no separate scheduler is required. Bids are validated against cash and minimum increments.

## TD-010: Tailwind 4 design tokens + small component classes
Colours and fonts are declared with `@theme` so utilities such as `bg-panel`, `text-mint` work everywhere. Reusable primitives (`.panel`, `.btn`, `.input`, `.tile`) live in `globals.css` to keep JSX readable and consistent, with `prefers-reduced-motion` honoured globally.

## TD-011: Trade-offer immutability
Trades snapshot both sides. Acceptance re-validates ownership, cash, houses and mortgages, then applies atomically inside the locked action. Offers auto-expire after 60s via tick, and engines validate that only the recipient can respond and only the offeror can cancel.

## TD-012: Scoped feature releases over placeholders
Unimplemented social features (friends, tournaments, spectators, password-reset UI) are documented as remaining work and deliberately have no UI affordances, matching the "no fake buttons" rule.

## TD-013: Living World is a pure, deterministic module
`src/lib/game/world.ts` owns schedules, definitions, modifiers and investments with no database, React or network access. The engine injects event logging and repair billing through `configureWorldHooks` so the module stays dependency-free and the engine keeps single responsibility. Randomness for event selection and investment outcomes arrives through the engine's injected `EngineContext.rng` (CSPRNG in production, seeded LCG in tests).

## TD-014: Global lap clock defined as the sum of player laps
Each player tracks `laps`; `world.globalLaps` is the sum across all players, incremented inside `advancePosition`. Event N activates at `frequency × N` global laps. This definition is player-count neutral (an 8-player table does not accelerate events 8×), testable, and matches the spec's "five loops" example. The scheduler is idempotent: a lap jump or restored snapshot activates at most one due event per sync and advances `nextEventLap` deterministically, so replays and restarts never duplicate history.

## TD-015: Forecasts reveal shape, never identity
A pending event is selected at forecast time (so the reveal is honest) and stored in the snapshot. `redactState` is applied at the service boundary before any snapshot is returned, replacing the pending event's name, icon, id and modifiers with placeholders while preserving category, districts, direction and activation lap. Unit and multiplayer integration tests assert the redaction. Server-side engine code always sees the full object.

## TD-016: Multiplicative, clamped modifiers over derived economics
Events never mutate prices or rents directly. `spaceModifiers()` aggregates every active modifier per target and returns clamped multipliers consumed by `rentFor`, `goSalaryFor`, `taxFor`, `buildCostFor`, `propertyValue` and `netWorth`. Multiplication is order-independent, so any snapshot resolves identically; clamping guarantees no combination can produce zero/negative rent or runaway economies. Tests simulate 40 global laps of world chaos and assert every rent is a finite non-negative integer and every balance stays non-negative.

## TD-017: Disasters are survivable by construction
Repair bills are charged through `payMoney`, which liquidates buildings and mortgages deeds before bankruptcy; disasters never delete ownership or houses. This satisfies "must not permanently destroy assets without explicit rules", keeps the asset graph intact and is covered by a solvency test.

## TD-018: Investments are opt-in and server-resolved
Only Expanded, World Chaos and custom rooms expose offers. An `invest` action is validated like any other action (turn, phase, cash, offer existence), deducts cash atomically and stores maturity lap. Resolution happens in `syncWorld` from the stored RNG, with risk volatility and event-category boosts, and payouts flow through the same credit path. Offers rotate per era and are stored in the snapshot for recovery.

## TD-019: Turn settlement keys on pending actions, not phase labels
`finishTurnAfterResolution` decides whether the turn may close by inspecting `pendingPurchase` and `auction`, not the `phase` string. A live regression showed that guarding on `phase === "AWAITING_PURCHASE"` deadlocked the turn after a successful purchase, because the phase is only relabelled by the settlement function itself. Actions now explicitly set `phase = RESOLVING_TILE` when clearing a pending purchase, and regression tests assert that buy/decline always reach a playable phase. Engine invariants of this kind must be tested through the transition, not only the economic outcome.
