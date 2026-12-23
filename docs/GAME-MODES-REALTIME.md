# Game Modes — Realtime Human-vs-Human Foundation

Backend for real player-vs-player **1v1** and **Arena** (single
elimination bracket) across the three games: `trading`, `aim`, `kart`.

Code: `lib/realtime.ts` (logic), `lib/realtime-db.ts` (own `pg` pool on the
same Neon `DATABASE_URL`; `lib/db/index.ts` does not export its pool),
`app/api/realtime/route.ts` (thin HTTP layer). The game client
(`components/play-game.tsx`) is **not** wired to this yet.

## Honest architecture limits

- **No WebSockets.** Vercel serverless functions cannot hold persistent
  WebSocket connections. This foundation is **HTTP polling (~1s)** against
  Neon Postgres: clients poll `GET /api/realtime?token=...` and POST score /
  heartbeat updates. That is enough for score-race games (both players play
  their own 60s window; only scores cross the wire), but it is not
  frame-level realtime.
- True WebSocket realtime needs a persistent service — e.g. PartyKit,
  Ably, Pusher, or Cloudflare Durable Objects — plus its credentials wired
  into Vercel env. None is configured today.
- **Stakes are recorded, not escrowed.** FPUSD balances still live in the
  browser (`localStorage`), so the server cannot debit a stake on join or
  credit a payout on win. `pool` figures are computed server-side from
  seats × stake and must be treated as the contract for a future
  server-side FPUSD ledger; the client must never be trusted for payout
  amounts. Until that ledger exists, do not present pool/payout as money
  actually moved.
- **Lazy resolution.** There is no background worker. A match that times
  out or whose player disconnects is decided on the next poll/action by
  anyone in the room. If every player in a room closes their tab, the room
  stays `running` in the DB until someone polls again.
- Identity is a bearer token (below), not wallet auth. Anyone holding the
  token is that player. There is no rate limiting yet.

## Identity

`join` mints a random 32-byte token and returns it once as `playerToken`.
Only its SHA-256 hash is stored (`rt_players.token_hash`). Pass
`playerToken` on later joins to keep the same `playerId`; an unknown token
simply mints a fresh player. Display names are sanitized server-side
(control/angle characters stripped, whitespace collapsed, max 24 chars,
fallback `Frog`).

## API contract

All responses are JSON with `Cache-Control: no-store`. Errors are
`{ "error": "..." }` with 400 (validation), 404 (unknown token), 409
(state conflict, e.g. scoring outside the match window), 503
(`DATABASE_URL` not configured), 500 (unexpected).

### POST /api/realtime — join

```json
{ "action": "join", "game": "trading|aim|kart", "mode": "1v1|arena",
  "seats": 8, "stake": 5, "name": "Froggy", "playerToken": "optional" }
```

- `stake`: **integer FPUSD 1..10**. Non-integer, `< 1`, or `> 10` → 400.
- `seats`: required for `arena`, one of `8|16|32`. Ignored for `1v1`
  (always 2).
- Matchmaking pairs only identical `game + mode + seats + stake` buckets.
  1v1 pairs the two oldest waiting players. Arena fills one room; when
  full, round 1 is seeded 1-vs-last, 2-vs-second-last, … and winners
  advance until one champion remains.
- Re-joining while already queued in the same bucket or active in a room
  is idempotent and returns current state. Joining a different bucket
  cancels a waiting queue entry. After `eliminated`/`champion`, joining
  again starts fresh.

### GET /api/realtime?token=...

Current state. Counts as a heartbeat; poll ~1s.

### POST actions with `{ "token": "..." }`

| action      | extra fields | effect |
|-------------|--------------|--------|
| `score`     | `score`      | Live score update inside the match window. |
| `finish`    | `score`      | Final score. Idempotent: repeats never change the recorded score. Both finals in → match decided immediately. |
| `heartbeat` | —            | Presence ping; returns state. |
| `leave`     | —            | Cancels a queue entry / filling-room seat, or forfeits the current match (opponent advances). |

### State shape (returned by every action)

```json
{
  "playerId": "uuid",
  "playerToken": "only on join responses",
  "name": "Froggy",
  "status": "queued|matched|waiting_round|champion|eliminated|idle",
  "queuePosition": 1,
  "roomId": "uuid|null",
  "game": "aim", "mode": "arena", "stake": 5, "seats": 8,
  "room": { "filled": 3, "seats": 8, "status": "filling|running|finished|cancelled" },
  "match": {
    "id": "uuid", "round": 1, "opponentName": "Rival",
    "startsAt": "ISO|null", "endsAt": "ISO|null",
    "pool": { "gross": 40, "fee": 4, "payout": 36 }
  },
  "myScore": 1200, "opponentScore": 900,
  "bracket": { "rounds": [ { "round": 1, "matches": [
    { "slot": 0, "playerA": "Froggy", "playerB": "Rival",
      "scoreA": 1200, "scoreB": 900, "winner": null,
      "status": "pending|running|finished" } ] } ] },
  "championName": null,
  "serverNow": "ISO"
}
```

Notes on fields:

- `status`: `queued` = waiting for a 1v1 opponent or an arena room to
  fill; `matched` = in a running match (including the 3s countdown);
  `waiting_round` = won and waiting for the next opponent; `champion` /
  `eliminated` are terminal for that room; `idle` = not queued (e.g.
  after leaving the queue — an extension beyond the join enum).
- `queuePosition` is 1-based among waiting players in the same 1v1 bucket;
  `null` otherwise (arena progress is `room.filled` / `room.seats`).
- `match` is `null` while queued/idle; `startsAt`/`endsAt` are `null`
  while waiting for the next-round opponent (`waiting_round`).
- `pool`: `gross = seats × stake`. Fee is **5% for 1v1** (gross =
  2 × stake, payout = 95%) and **10% for arena** (payout = 90%), rounded
  to 2 decimals. Computed server-side only.
- `myScore` / `opponentScore` are the last reported (clamped) scores, or
  `null` before any report / when not in a match.

## Match rules enforced server-side

- **Server clock only.** Matches start 3s after pairing/advancement
  (`startsAt`) and run **60 seconds** (`endsAt`). `score` is accepted from
  `startsAt` to `endsAt + 2s`; `finish` until `endsAt + 10s`. Scoring
  before start or after the window → 409.
- **Score bounds (clamped, never trusted):** trading 0..2000 (portfolio
  from $200), aim 0..12000, kart 0..9000, plus an elapsed-time ceiling
  for aim/kart so a max score cannot appear in the first seconds.
  Non-finite scores → 400.
- **Decision:** both final scores → higher score wins immediately.
  Otherwise at `endsAt + 10s` the last reported scores decide. Ties:
  earlier final submission, then better (lower) seed — a bracket always
  produces a winner.
- **Disconnect forfeit:** heartbeat (any poll/score/heartbeat call) older
  than **12s** after match start while the opponent is present → forfeit.
  Queued/filling-room ghosts (no heartbeat for 15s) are evicted during
  matchmaking so nobody pairs with a closed tab.
- **Concurrency:** every mutation is a transaction. Join takes
  transaction-scoped advisory locks (player, then bucket) and row locks
  (`SELECT ... FOR UPDATE` / `SKIP LOCKED`) so concurrent joins cannot
  double-pair or overfill a room. Room mutations serialize on the room
  row lock.

## Tables

Created idempotently on first use (`CREATE TABLE IF NOT EXISTS` under an
advisory lock, so concurrent cold starts cannot race). Prefixed `rt_` to
avoid colliding with the whitelist/score tables in the same Neon database:

- `rt_players` — id, token hash, name, heartbeat.
- `rt_queue_entries` — one row per join attempt (`waiting|matched|done|cancelled`); partial unique index enforces one waiting entry per player.
- `rt_rooms` — game/mode/seats/stake, `filling|running|finished|cancelled`, champion.
- `rt_room_players` — seat/seed per player, `active|eliminated|champion`.
- `rt_matches` — bracket slots (`round`, `slot`), scores, finals, winner, reason (`score|timeout|forfeit_leave|forfeit_disconnect`), server start/end times.

## Client integration checklist (future, not done here)

1. On mode select: `join`, persist `playerToken`, poll GET every ~1s.
2. Start local gameplay at `match.startsAt` (use `serverNow` offset, not
   the device clock); POST `score` ~1s and `finish` at local game end.
   Note aim/kart rounds are 30s locally while the server window is 60s —
   both players finishing early resolves the match immediately.
3. Render `opponentScore`, `room.filled/seats`, and `bracket` from state.
4. `leave` on backing out; stop polling on `champion`/`eliminated`/`idle`.
5. Before real stakes: server-side FPUSD ledger (debit on join, credit
   `pool.payout` to champion) — until then stakes are honor-system.

## Online penuh update (23 Dec 2026)

- **FPUSD ledger server-authoritative** (`rt_accounts` + `rt_ledger`, integer
  cents): $5,000 starting grant once per player, stake $1-$10 debited to
  escrow on join, refunded on queue/filling-room leave or ghost eviction,
  champion payout + service fee (1v1 5%, Arena 10%) credited atomically with
  idempotency keys (`grant:`, `escrow:`, `refund:`, `payout:`, `fee:`).
  Adventure level rewards credit through the same ledger, once per
  player+game+level, amount taken from the server level table.
- **Push channel**: `GET /api/realtime/stream?token=` is a persistent SSE
  connection; the server pushes authoritative state changes within ~500ms
  and the stream doubles as heartbeat. A standalone WebSocket gateway lives
  in `realtime-ws/` (forwards actions to this API, pushes state); set
  `NEXT_PUBLIC_FROGY_WS_URL` once it is deployed on a persistent host
  (Cloudflare/PartyKit/Render/Fly/VPS — needs the owner's account login).
  Client order: WebSocket -> SSE -> polling fallback.
- **Anti-cheat**: score submissions carry a monotonic `seq`; the server
  stores a hash-chained `rt_score_events` log, rejects replayed/out-of-order
  seq, score decreases (aim/kart) and impossible score velocity. Full
  input-replay simulation is still future work.
- **Tests**: `scripts/test-realtime-e2e.mjs` (2-client 1v1 + 8-client Arena
  + ledger/refund/idempotency) and `realtime-ws/test.mjs` (2 WebSocket
  clients through the gateway).

## Economy v3 (23 Dec 2026)

- One balance only: **FPUSD**. New players get a one-time **100 FPUSD**
  grant they can stake online and redeem toward packs immediately. There
  is no separate training currency in the UI or player flow.
- More FPUSD from quests, capped Adventure rewards, referrals after
  7 days, and online profit. Stake returns to the champion inside the
  pool payout; 1v1 rake 5% and Arena rake 10% are burned as service fee.
  Trading match capital ($200 portfolio) is score only; chart profit
  never mints FPUSD.
- Migration: existing players keep their FPUSD balance and receive the
  100 FPUSD grant exactly once (`grant-v3:<playerId>` idempotency key,
  never double). The old 5,000 grant / training balance is removed from
  the player flow and never converts into FPUSD; legacy champions keep
  only profit above their own old-grant stake.
- Earning caps: daily quests 60 FPUSD, weekly quests 200, streak 20/week,
  Adventure max 30/day inside the daily cap. Perfect quest week:
  60x7 + 200 + 20 = **640 FPUSD/week** before online profit.
- Referral: up to 200 FPUSD per active player, cap 1,000/week, pending
  7 days.
- Pack prices: Common **350**, Rare **1,200**, Epic **3,500**,
  Legendary **10,000 FPUSD**. From the 100 grant, Common needs 250 more:
  about 2.7 days of perfect quests, about 4 days for a typical player.
  Online profit can accelerate this, but it is zero-sum minus rake.
- No per-wallet pack limit: a player may redeem as many packs as their
  FPUSD and remaining pack stock allow. `pack-check` is the authoritative
  balance pre-check; `rt_pack_redemptions` records redemptions for stock
  accounting and silent anti-sybil review of multi-account clusters.
  Mainnet voucher/claim is not live yet; `pack-check` does not debit
  FPUSD or reserve a pack until that path is connected.

## Aim/Kart score calibration (23 Dec 2026)

- Score only decides who receives an existing stake pool; it never mints
  FPUSD. FPUSD still comes only from the 100 grant, capped quests,
  capped Adventure rewards, referrals, and zero-sum online profit.
- Aim: hit +40 plus combo +4 per step (best hit +80), miss -25, and a
  350ms shot cooldown. Practice rival 2,200-3,200. Adventure target
  1,600 + 350 per level after L1.
- Kart: coin +100, shell hit +200, crash -150, distance = speed / 30
  (820 points/minute cruising, 1,240 at full boost). Practice rival
  2,400-3,400. Adventure target 1,800 + 400 per level after L1.
- Monte Carlo medians for 60 seconds: Aim casual 1,297 / ordinary 2,521 /
  skilled 7,116 / expert 10,616; Kart casual 1,220 / ordinary 2,790 /
  skilled 4,980 / expert 6,540. Guarded by
  `scripts/test-score-calibration.mjs`.
- Break-even after rake: 1v1 needs a 52.63% win rate. Arena champion
  break-even is 13.89% (8 seats), 6.94% (16), 3.47% (32), equal to
  51.79% / 51.33% / 51.06% wins per elimination round.
