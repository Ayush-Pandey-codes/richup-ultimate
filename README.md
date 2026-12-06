# Richup Ultimate

A production-quality, server-authoritative online property trading board game. Built with Next.js (App Router), React 19, TypeScript strict mode, Tailwind CSS 4, Framer Motion and PostgreSQL via Drizzle ORM.

> Original branding, board, card content and artwork. Not affiliated with, and does not reuse assets from, any existing commercial board game or website.

## Feature status

| Area | Status |
| --- | --- |
| Accounts (guest, register, login, logout, upgrade, profile edit, delete) | ✅ |
| Sessions (HTTP-only cookie, scrypt hashes, 30-day expiry) | ✅ |
| Lobby (private/public rooms, codes, invite links, ready checks, host settings, AI seats) | ✅ |
| Matchmaking (quick play pool, public room browser, code join, resume match) | ✅ |
| 40-space original board (properties, railroads, utilities, taxes, cards, jail) | ✅ |
| Full engine (move, GO salary, rent, groups, houses/hotels, mortgages, jail, cards, trades, auctions, bankruptcy, victory) | ✅ |
| Living World (36 original events, 8 categories, 5 rarities, forecasts, temporary/extended/permanent durations, district economy, investments) | ✅ |
| Real-time state sync (server-authoritative, row-locked transactions, versioned snapshots) | ✅ |
| AI opponents (easy/medium/hard, purchases, building, mortgages, auctions, trade responses) | ✅ |
| Chat with rate limit, sanitisation, mute and report | ✅ |
| Game modes (Classic, Quick, Long, Expanded, World Chaos, private/public, AI practice) | ✅ |
| Leaderboards (weekly/monthly/all-time, wins/rating/earnings) from server-recorded matches | ✅ |
| Profiles, stats, achievements, match history | ✅ |
| Optional sound effects, reduced-motion support, keyboard-accessible dialogs | ✅ |
| Tests (game engine unit tests + multiplayer service integration tests) | ✅ |

See `DEVELOPMENT_STATUS.md` for the detailed milestone checklist and `TECHNICAL_DECISIONS.md` for architecture rationale.

## Stack

- **Next.js 16 / React 19 / TypeScript (strict)** — App Router, server components for data reads.
- **PostgreSQL + Drizzle ORM** — schema in `src/db/schema.ts`, applied with `drizzle-kit push`.
- **Tailwind CSS 4** design system in `src/app/globals.css`.
- **Framer Motion** board/token animation, **Lucide** icons, **Zustand** client settings, **Zod** request validation, **Vitest** tests.
- **Server-authoritative engine** in `src/lib/game/*` — pure TypeScript, no React, no database access, deterministic with an injected RNG.

## Local development

```bash
cp .env.example .env          # set DATABASE_URL
npm install
npx drizzle-kit push          # create tables
npm run dev                   # http://localhost:3000
```

Useful commands:

```bash
npm run typecheck                 # strict TypeScript
npm run build                     # production build
npx vitest run tests/engine.test.ts       # engine unit tests (no DB required)
DATABASE_URL=... npx vitest run tests/multiplayer.test.ts   # multiplayer service tests
```

## Architecture

```
src/
  app/                 App Router pages + API route handlers
    api/auth/[action]  guest | register | upgrade | login | logout | verify | me
    api/rooms[/code]   lobby listing, create, join, ready, start, settings, AI seats
    api/matchmaking    quick-play pool
    api/games/[id]/    state (with server tick), action, chat
  components/          board, site chrome, profile views
  db/                  Drizzle schema + pool
  lib/
    auth.ts            scrypt hashing + session cookies
    api.ts             request helpers, rate limiting, chat sanitisation
    game-service.ts    transactional persistence, finalisation, statistics
    room-service.ts    room lifecycle and seat management
    stats.ts           profiles, history, leaderboards
    game/
      types.ts         shared contracts, rules, actions
      board.ts         original 40-space board definition
      cards.ts         original Chance / Community decks
      engine.ts        state machine, movement, rent, building, trades, auctions
      ai.ts            three AI personalities using validated actions
      tick.ts          timers, auto-play safety net, AI scheduling
```

### Server authority

Every client request is only an **action intent**. The server:

1. Loads the match row with `SELECT … FOR UPDATE` inside a transaction.
2. Verifies membership from `game_players` (not from the payload).
3. Applies the action through the pure engine, which validates the actor, turn, phase, cash and ownership.
4. Ticks timers and AI turns.
5. Persists the new snapshot with an incremented `version`, finalising stats when the match ends.
6. Returns the authoritative snapshot. The client never computes rent, dice, ownership or winners.

Dice use `node:crypto.randomInt`. The engine only ever receives an RNG function, which makes it deterministic in tests.

### Real-time transport

The platform runs a single Next.js process (no long-lived Socket.IO process available in this environment). Real-time state is therefore delivered through a versioned, row-locked HTTP snapshot channel polled every 1.5s (rooms: 2.5s), with the server resolving timers and AI moves on each read. The transport is isolated behind `GameClient`'s `apply()` + polling hook, and the API contract is transport-agnostic, so migrating to Socket.IO later requires no engine or rule changes. Details and trade-offs: `TECHNICAL_DECISIONS.md`.

## Rules summary

- 2–8 players; classic, quick, long, expanded and world-chaos presets; host can tune starting cash, GO salary, auctions, rent multiplier, jail fine, turn timer, world-event frequency, investments and seats.
- **Living World:** every player's completed loop feeds a shared global clock; every N global laps (5 classic, 3 chaos) a forecast reveals a coming event's category, districts and direction, then the event activates for the whole table. 36 original events across economics, property, disasters, transport, politics, technology, trade and specials; rarity weights 50/25/15/8/2; temporary/extended/permanent durations; multiplicative clamped modifiers on rents, valuations, salaries, taxes and build costs.
- **Investments (Expanded/Chaos):** rotating projects that mature after several laps, with risk volatility and event-driven returns.
- Colour group monopoly doubles undeveloped rent; even building; four houses then a hotel; half-price sales; mortgages at 50% with a 55% buy-back.
- Railroads $25/$50/$100/$200; utilities 4× or 10× dice.
- Trades of cash and unencumbered deeds, re-validated at acceptance, auto-expiring after 60s.
- Declined purchases open a 25s auction (configurable). Highest bidder cannot pass; bids require $10 increments and cannot exceed cash.
- Three doubles in a turn send you to Detention. Three failed release attempts charge the fine and force a move.
- Automatic liquidation (sell buildings, mortgage deeds) before bankruptcy. Last solvent player wins.

## Environment variables

| Name | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string. |
| `APP_URL` | recommended | Public base URL used for verification links and redirects. |
| `EMAIL_DELIVERY` | optional | `manual` (default) returns the verification link in the signup response because no SMTP provider is configured. Set `smtp` when mail delivery is wired. |

No secret is exposed with a `NEXT_PUBLIC_` prefix. Session tokens live in HTTP-only, SameSite=Lax cookies (Secure in production) and are stored hashed in the database.

## Deployment

### Vercel + managed PostgreSQL (recommended for this codebase)

1. Create a managed PostgreSQL database and set `DATABASE_URL` (use a pooled connection string).
2. Set `APP_URL` to your deployed origin.
3. Deploy the repository; Vercel builds with `npm run build`.
4. Run `npx drizzle-kit push` against the production database once.
5. Point uptime monitoring at `/api/health`.

The realtime channel is HTTP polling, so it works on serverless platforms without sticky sessions. If you add Socket.IO later, host that gateway on a persistent Node service (Fly.io, Railway, Render, ECS) with Redis for cross-instance rooms — do not place it on a platform that cannot hold WebSocket connections.

### Docker

```bash
docker compose up --build
docker compose exec web npx drizzle-kit push
```

The image uses Next.js standalone output, runs as a non-root user and exposes a `/api/health` healthcheck. `docker-compose.yml` provisions PostgreSQL 16.

## Security

- Passwords are hashed with `scrypt` (16-byte salt, 64-byte key) and compared with `timingSafeEqual`.
- Sessions: 32-byte random tokens, SHA-256 hashed at rest, HTTP-only cookies, 30-day expiry, server-side revocation.
- Every API route validates input with Zod and enforces authentication plus membership authorisation.
- Rate limits on auth, room creation, joining, actions, chat and reports.
- Chat is control-character stripped, length-capped and rate-limited; unsafe players can be muted and reported.
- Database transactions with row locks prevent duplicate actions, double purchases and auction races.
- Actions are rejected unless the actor owns the turn and the phase allows it, so replayed requests fail safely.
- Interactive error paths log server-side but never leak stack traces to clients.

## Tests

```bash
npx vitest run                       # engine + world tests (no database needed)
DATABASE_URL=... npx vitest run      # adds multiplayer integration tests
```

49 tests cover the rules engine, the Living World scheduler/economy and multiplayer persistence, including a regression test for purchase-turn settlement.

## Known limitations

- Transport is polling rather than WebSockets in this deployment (documented above). Targets a single Node instance; horizontal scaling requires a shared lock/coordination layer (e.g. Redis) because turn locks use Postgres row locks.
- Email delivery is not connected; verification links are returned once at signup (`EMAIL_DELIVERY=manual`) and password reset is not exposed in the UI.
- Friends, tournaments/spectator mode and full moderation dashboards are not shipped; reports are persisted for review. Buttons for unsupported features are intentionally absent.
- World events are globally scoped by design; there is no per-player targeting, so "fairness" is achieved through scope and clamping rather than compensation.
- Investment history is persisted inside match snapshots (`world.resolved`) rather than a dedicated ledger table; only world-event activations are separately logged.
- Houses/hotels are tracked as development levels (0–5) per deed; the bank inventory cap is enforced per aggregate build level rather than per physical piece.
- Historical match replays are stored as final snapshots only; event sourcing every action is future work.
