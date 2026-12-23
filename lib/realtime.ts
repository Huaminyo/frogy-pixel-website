import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { adventureLevel } from './game-modes'
import { ADVENTURE_DAILY_CAP_FPUSD, DAILY_QUEST_CAP_FPUSD, PACK_PRICES_FPUSD, PACK_REDEEM_LIMIT_DAYS, PRACTICE_GRANT, type PackTier } from './economy'
import { getRealtimePool } from './realtime-db'

// ---------------------------------------------------------------------------
// Realtime human-vs-human matchmaking foundation (HTTP polling on Neon).
//
// Vercel serverless cannot hold persistent WebSocket connections, so this
// layer is deliberately polling-based: clients poll GET /api/realtime about
// once per second and POST score/heartbeat updates. All state lives in
// Postgres; every mutation runs in a transaction and matchmaking is
// serialized per bucket with a transaction-scoped advisory lock, so two
// concurrent joins can never be paired into the same slot twice.
//
// FPUSD is server-authoritative and earned-only: every player has an
// rt_accounts row (integer cents) plus a separate practice-chip balance.
// Practice chips can never stake online or redeem packs. Joining debits
// earned FPUSD from balance into escrow,
// leaving/eviction refunds it, and the champion is credited the pool payout
// (minus the house fee) from escrow in the same transaction that decides
// the final. Every movement is an rt_ledger row with a unique
// idempotency_key, so retries/repeats never double-debit or double-pay.
// ---------------------------------------------------------------------------

export const REALTIME_GAMES = ['trading', 'aim', 'kart'] as const
export type RealtimeGame = (typeof REALTIME_GAMES)[number]
export const REALTIME_MODES = ['1v1', 'arena'] as const
export type RealtimeMode = (typeof REALTIME_MODES)[number]
export const STAKE_MIN = 1
export const STAKE_MAX = 10 // integer FPUSD, 1..10
export const ARENA_SEATS = [8, 16, 32] as const

export const MATCH_DURATION_SECONDS = 60
export const MATCH_COUNTDOWN_SECONDS = 3
export const HEARTBEAT_TIMEOUT_SECONDS = 12
/** A queued player whose heartbeat is older than this is treated as gone. */
const QUEUE_STALE_SECONDS = 15
/** Grace after endsAt during which a final score is still accepted. */
const FINISH_GRACE_SECONDS = 10
const SCORE_GRACE_SECONDS = 2
const FEE_RATE: Record<RealtimeMode, number> = { '1v1': 0.05, arena: 0.1 }
/** One-time practice chips. Never stakeable online, never redeemable. */
export const PRACTICE_GRANT_CENTS = PRACTICE_GRANT * 100
/** @deprecated Legacy grant was practice value, not earned FPUSD. */
export const STARTING_BALANCE_CENTS = 0

// Plausible score ceilings per game, derived from the client mechanics in
// components/play-game.tsx (trading: $200 portfolio for 60s; aim: max
// +200/hit; kart: distance + 150/coin + 300/shell). Scores are clamped to
// these bounds server-side; the client can never report above them.
const SCORE_BOUNDS: Record<RealtimeGame, { min: number; max: number; perSecond: number; base: number }> = {
  trading: { min: 0, max: 2_000, perSecond: Number.POSITIVE_INFINITY, base: 2_000 },
  aim: { min: 0, max: 30_000, perSecond: 600, base: 1_000 },
  kart: { min: 0, max: 20_000, perSecond: 900, base: 1_500 },
}

// Anti-cheat rate limits between consecutive accepted score events:
// aim/kart scores may never decrease and may rise at most
// perSecond*dt + base; trading equity may move at most that much either way.
const SCORE_DELTA_LIMITS: Record<RealtimeGame, { perSecond: number; base: number }> = {
  trading: { perSecond: 400, base: 600 },
  aim: { perSecond: 600, base: 400 },
  kart: { perSecond: 900, base: 600 },
}

export type RealtimeStatus =
  | 'queued'
  | 'matched'
  | 'waiting_round'
  | 'champion'
  | 'eliminated'
  | 'idle' // after leaving the queue (extension beyond the join enum)

export interface RealtimePoolInfo {
  gross: number
  fee: number
  payout: number
}

export interface RealtimeMatchInfo {
  id: string
  round: number
  opponentName: string | null
  startsAt: string | null
  endsAt: string | null
  pool: RealtimePoolInfo
}

export interface BracketMatchSummary {
  slot: number
  playerA: string | null
  playerB: string | null
  scoreA: number | null
  scoreB: number | null
  winner: string | null
  status: 'pending' | 'running' | 'finished'
}

export interface RealtimeState {
  playerId: string
  /** Only present on the join response that minted/reused the identity. */
  playerToken?: string
  name: string
  status: RealtimeStatus
  queuePosition: number | null
  roomId: string | null
  game: RealtimeGame | null
  mode: RealtimeMode | null
  stake: number | null
  seats: number | null
  room: { filled: number; seats: number; status: string } | null
  match: RealtimeMatchInfo | null
  myScore: number | null
  opponentScore: number | null
  bracket: { rounds: { round: number; matches: BracketMatchSummary[] }[] } | null
  championName: string | null
  /** Earned, redeemable FPUSD balance (decimal dollars). */
  balance: number
  /** Practice chips for Practice/Adventure training only. */
  practiceBalance: number
  /** FPUSD currently held in escrow for queued/active entries. */
  escrow: number
  /** Pool payout credited to this player as champion, else null. */
  payout: number | null
  /** Terminal result once the room is finished, else null. */
  result: 'win' | 'loss' | null
  /** FPUSD credited by an adventure claim (0 if already claimed). */
  adventureReward?: number
  serverNow: string
}

export class RealtimeError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

// ---------------------------------------------------------------------------
// Schema (idempotent). Tables are rt_-prefixed so they cannot collide with
// the whitelist/score tables sharing this Neon database.
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS rt_players (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rt_rooms (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL CHECK (game IN ('trading','aim','kart')),
  mode TEXT NOT NULL CHECK (mode IN ('1v1','arena')),
  seats INTEGER NOT NULL CHECK (seats IN (2,8,16,32)),
  stake INTEGER NOT NULL CHECK (stake BETWEEN 1 AND 10),
  status TEXT NOT NULL DEFAULT 'filling' CHECK (status IN ('filling','running','finished','cancelled')),
  champion_player_id TEXT REFERENCES rt_players(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS rt_queue_entries (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES rt_players(id),
  game TEXT NOT NULL,
  mode TEXT NOT NULL,
  seats INTEGER NOT NULL,
  stake INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','matched','done','cancelled')),
  room_id TEXT REFERENCES rt_rooms(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS rt_queue_one_waiting_per_player
  ON rt_queue_entries(player_id) WHERE status = 'waiting';
CREATE INDEX IF NOT EXISTS rt_queue_bucket_idx
  ON rt_queue_entries(game, mode, seats, stake, status, created_at);
CREATE INDEX IF NOT EXISTS rt_queue_player_idx
  ON rt_queue_entries(player_id, created_at DESC);
CREATE TABLE IF NOT EXISTS rt_room_players (
  room_id TEXT NOT NULL REFERENCES rt_rooms(id),
  player_id TEXT NOT NULL REFERENCES rt_players(id),
  seed INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','eliminated','champion')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, player_id),
  UNIQUE (room_id, seed)
);
CREATE TABLE IF NOT EXISTS rt_matches (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rt_rooms(id),
  round INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  player_a TEXT REFERENCES rt_players(id),
  player_b TEXT REFERENCES rt_players(id),
  score_a DOUBLE PRECISION,
  score_b DOUBLE PRECISION,
  final_a BOOLEAN NOT NULL DEFAULT FALSE,
  final_b BOOLEAN NOT NULL DEFAULT FALSE,
  final_a_at TIMESTAMPTZ,
  final_b_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','finished')),
  winner_player_id TEXT REFERENCES rt_players(id),
  reason TEXT,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  UNIQUE (room_id, round, slot)
);
CREATE INDEX IF NOT EXISTS rt_matches_room_idx ON rt_matches(room_id, round, slot);
CREATE INDEX IF NOT EXISTS rt_rooms_filling_idx
  ON rt_rooms(game, mode, seats, stake, status, created_at);
CREATE TABLE IF NOT EXISTS rt_accounts (
  player_id TEXT PRIMARY KEY REFERENCES rt_players(id),
  balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  escrow_cents BIGINT NOT NULL DEFAULT 0 CHECK (escrow_cents >= 0),
  practice_cents BIGINT NOT NULL DEFAULT 0 CHECK (practice_cents >= 0),
  economy_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- amount_cents is signed from the player's perspective: credits to balance
-- (grant/refund/payout/adventure) and the house fee are positive; the
-- escrow debit and escrow consumption are negative. balance_after_cents /
-- escrow_after_cents snapshot the account after the movement (NULL for the
-- house fee row, whose player_id is NULL). room_id/entry_id are plain TEXT
-- (no FK) because the escrow debit is posted before its queue entry row is
-- inserted, inside the same transaction.
CREATE TABLE IF NOT EXISTS rt_ledger (
  id TEXT PRIMARY KEY,
  player_id TEXT REFERENCES rt_players(id),
  kind TEXT NOT NULL CHECK (kind IN
    ('grant','escrow','refund','payout','fee','escrow_consume','adventure',
     'practice_grant','migration','quest','streak','referral','pack')),
  amount_cents BIGINT NOT NULL,
  balance_after_cents BIGINT,
  escrow_after_cents BIGINT,
  idempotency_key TEXT NOT NULL UNIQUE,
  room_id TEXT,
  entry_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rt_ledger_player_idx ON rt_ledger(player_id, created_at);
CREATE INDEX IF NOT EXISTS rt_ledger_entry_idx ON rt_ledger(entry_id);
CREATE INDEX IF NOT EXISTS rt_ledger_room_idx ON rt_ledger(room_id);
CREATE TABLE IF NOT EXISTS rt_score_events (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES rt_matches(id),
  player_id TEXT NOT NULL REFERENCES rt_players(id),
  seq INTEGER NOT NULL,
  score DOUBLE PRECISION NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, player_id, seq)
);
CREATE INDEX IF NOT EXISTS rt_score_events_match_idx
  ON rt_score_events(match_id, player_id, seq DESC);
ALTER TABLE rt_accounts ADD COLUMN IF NOT EXISTS practice_cents BIGINT NOT NULL DEFAULT 0 CHECK (practice_cents >= 0);
ALTER TABLE rt_accounts ADD COLUMN IF NOT EXISTS economy_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rt_ledger DROP CONSTRAINT IF EXISTS rt_ledger_kind_check;
ALTER TABLE rt_ledger ADD CONSTRAINT rt_ledger_kind_check CHECK (kind IN
  ('grant','escrow','refund','payout','fee','escrow_consume','adventure',
   'practice_grant','migration','quest','streak','referral','pack'));
CREATE TABLE IF NOT EXISTS rt_pack_redemptions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES rt_players(id),
  wallet TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('Common','Rare','Epic','Legendary')),
  price_cents BIGINT NOT NULL CHECK (price_cents > 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','voucher_issued','claimed','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rt_pack_wallet_idx ON rt_pack_redemptions(lower(wallet), created_at DESC);
CREATE INDEX IF NOT EXISTS rt_pack_player_idx ON rt_pack_redemptions(player_id, created_at DESC);
`

let schemaReady: Promise<void> | null = null

async function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const client = await getRealtimePool().connect()
      try {
        await client.query('BEGIN')
        // Serialize concurrent cold starts so CREATE TABLE IF NOT EXISTS
        // cannot race itself into a duplicate-type error.
        await client.query('SELECT pg_advisory_xact_lock($1)', [727_272_001])
        await client.query(SCHEMA_SQL)
        await client.query('COMMIT')
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined)
        schemaReady = null
        throw err
      } finally {
        client.release()
      }
    })()
  }
  return schemaReady
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Frog'
  const cleaned = raw
    .replace(/[<>\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24)
    .trim()
  return cleaned.length > 0 ? cleaned : 'Frog'
}

function poolCentsFor(mode: RealtimeMode, seats: number, stake: number) {
  const grossCents = seats * stake * 100
  const feeCents = Math.round(grossCents * FEE_RATE[mode])
  return { grossCents, feeCents, payoutCents: grossCents - feeCents }
}

function poolFor(mode: RealtimeMode, seats: number, stake: number): RealtimePoolInfo {
  const gross = seats * stake
  const fee = Math.round(gross * FEE_RATE[mode] * 100) / 100
  return { gross, fee, payout: Math.round((gross - fee) * 100) / 100 }
}

export function validateStake(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < STAKE_MIN || raw > STAKE_MAX) {
    throw new RealtimeError(400, `stake must be an integer FPUSD amount between ${STAKE_MIN} and ${STAKE_MAX}`)
  }
  return raw
}

function clampScore(game: RealtimeGame, raw: unknown, elapsedSeconds: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    throw new RealtimeError(400, 'score must be a finite number')
  }
  const bounds = SCORE_BOUNDS[game]
  const elapsedCap = bounds.base + Math.max(0, elapsedSeconds) * bounds.perSecond
  const cap = Math.min(bounds.max, elapsedCap)
  const clamped = Math.min(cap, Math.max(bounds.min, raw))
  return Math.round(clamped * 100) / 100
}

async function inTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema()
  const client = await getRealtimePool().connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw err
  } finally {
    client.release()
  }
}

interface PlayerRow {
  id: string
  name: string
  last_heartbeat_at: Date
}

async function playerByToken(client: PoolClient, token: unknown): Promise<PlayerRow> {
  if (typeof token !== 'string' || token.length < 16 || token.length > 128) {
    throw new RealtimeError(400, 'token is required')
  }
  const { rows } = await client.query<PlayerRow>(
    'SELECT id, name, last_heartbeat_at FROM rt_players WHERE token_hash = $1',
    [hashToken(token)],
  )
  if (rows.length === 0) throw new RealtimeError(404, 'unknown player token')
  return rows[0]
}

async function touchHeartbeat(client: PoolClient, playerId: string): Promise<void> {
  await client.query('UPDATE rt_players SET last_heartbeat_at = now() WHERE id = $1', [playerId])
}

interface EntryRow {
  id: string
  player_id: string
  game: RealtimeGame
  mode: RealtimeMode
  seats: number
  stake: number
  status: string
  room_id: string | null
  created_at: Date
}

async function latestEntry(client: PoolClient, playerId: string): Promise<EntryRow | null> {
  const { rows } = await client.query<EntryRow>(
    `SELECT * FROM rt_queue_entries WHERE player_id = $1
     ORDER BY created_at DESC, id DESC LIMIT 1`,
    [playerId],
  )
  return rows[0] ?? null
}


// ---------------------------------------------------------------------------
// FPUSD ledger. All money is integer cents. Every helper assumes the caller
// holds a transaction; account rows are locked FOR UPDATE before any amount
// is computed, and the ledger row is inserted (ON CONFLICT DO NOTHING on the
// idempotency key) before the account is mutated, so a repeated operation
// is a no-op instead of a double movement.
// ---------------------------------------------------------------------------

interface AccountState {
  balanceCents: number
  escrowCents: number
  practiceCents: number
  economyVersion: number
}

interface AccountRow {
  balance_cents: string
  escrow_cents: string
  practice_cents: string
  economy_version: number
}

function toAccount(row: AccountRow): AccountState {
  return {
    balanceCents: Number(row.balance_cents),
    escrowCents: Number(row.escrow_cents),
    practiceCents: Number(row.practice_cents),
    economyVersion: Number(row.economy_version),
  }
}

async function postLedger(
  client: PoolClient,
  row: {
    playerId: string | null
    kind: string
    amountCents: number
    balanceAfterCents: number | null
    escrowAfterCents: number | null
    idempotencyKey: string
    roomId?: string | null
    entryId?: string | null
  },
): Promise<boolean> {
  const { rows } = await client.query(
    `INSERT INTO rt_ledger
       (id, player_id, kind, amount_cents, balance_after_cents, escrow_after_cents,
        idempotency_key, room_id, entry_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [
      randomUUID(),
      row.playerId,
      row.kind,
      row.amountCents,
      row.balanceAfterCents,
      row.escrowAfterCents,
      row.idempotencyKey,
      row.roomId ?? null,
      row.entryId ?? null,
    ],
  )
  return rows.length > 0
}

async function ledgerAmount(client: PoolClient, idempotencyKey: string): Promise<number | null> {
  const { rows } = await client.query<{ amount_cents: string }>(
    'SELECT amount_cents FROM rt_ledger WHERE idempotency_key = $1',
    [idempotencyKey],
  )
  return rows[0] ? Number(rows[0].amount_cents) : null
}

async function setAccount(
  client: PoolClient,
  playerId: string,
  balanceCents: number,
  escrowCents: number,
  practiceCents?: number,
): Promise<void> {
  await client.query(
    `UPDATE rt_accounts
     SET balance_cents = $2, escrow_cents = $3,
         practice_cents = COALESCE($4, practice_cents), economy_version = 2,
         updated_at = now()
     WHERE player_id = $1`,
    [playerId, balanceCents, escrowCents, practiceCents ?? null],
  )
}

/**
 * Create/migrate the account. New players start at 0 earned FPUSD and get
 * 5,000 practice chips. Legacy accounts keep their full ledger history, but
 * the old 5,000 grant is converted to practice chips; only proven earned
 * value remains redeemable: Adventure/quest/streak/referral credits plus
 * online payout profit above the player's own consumed stake. Any legacy
 * escrow still held is settled/refunded back to practice by those paths.
 */
async function ensureAccount(client: PoolClient, playerId: string): Promise<AccountState> {
  await client.query(
    'INSERT INTO rt_accounts (player_id) VALUES ($1) ON CONFLICT (player_id) DO NOTHING',
    [playerId],
  )
  const { rows } = await client.query<AccountRow>(
    `SELECT balance_cents, escrow_cents, practice_cents, economy_version
     FROM rt_accounts WHERE player_id = $1 FOR UPDATE`,
    [playerId],
  )
  const account = toAccount(rows[0])
  if (account.economyVersion >= 2) return account

  const legacyGrant = await ledgerAmount(client, `grant:${playerId}`)
  const { rows: earnedRows } = await client.query<{ earned_cents: string }>(
    `SELECT COALESCE(SUM(amount_cents), 0)::text AS earned_cents
     FROM rt_ledger
     WHERE player_id = $1 AND kind IN
       ('adventure','quest','streak','referral','payout','escrow','refund','pack')`,
    [playerId],
  )
  // Signed ledger math excludes the legacy grant: earned credits and payout
  // add, escrow debits subtract, refunds add back. A lost stake therefore
  // stays lost and a champion keeps only payout above their own stake.
  const earnedCents = Math.max(0, Number(earnedRows[0]?.earned_cents ?? 0))
  // Do not let an old balance above proven earnings survive as FPUSD. If a
  // legacy stake is still in escrow, it is not counted as earned balance.
  const balanceCents = legacyGrant === null ? Math.min(account.balanceCents, earnedCents) : earnedCents
  const practiceCents = Math.max(account.practiceCents, PRACTICE_GRANT_CENTS)
  const posted = await postLedger(client, {
    playerId,
    kind: legacyGrant === null ? 'practice_grant' : 'migration',
    amountCents: practiceCents,
    balanceAfterCents: balanceCents,
    escrowAfterCents: account.escrowCents,
    idempotencyKey: `economy-v2:${playerId}`,
  })
  if (!posted) {
    const { rows: fresh } = await client.query<AccountRow>(
      `SELECT balance_cents, escrow_cents, practice_cents, economy_version
       FROM rt_accounts WHERE player_id = $1`,
      [playerId],
    )
    return toAccount(fresh[0])
  }
  await setAccount(client, playerId, balanceCents, account.escrowCents, practiceCents)
  return { balanceCents, escrowCents: account.escrowCents, practiceCents, economyVersion: 2 }
}

async function accountForState(client: PoolClient, playerId: string): Promise<AccountState> {
  const { rows } = await client.query<AccountRow>(
    `SELECT balance_cents, escrow_cents, practice_cents, economy_version
     FROM rt_accounts WHERE player_id = $1`,
    [playerId],
  )
  if (rows[0] && Number(rows[0].economy_version) >= 2) return toAccount(rows[0])
  return ensureAccount(client, playerId)
}

/** Debit a stake from balance into escrow for a queue entry about to exist. */
async function debitEscrow(
  client: PoolClient,
  playerId: string,
  entryId: string,
  stakeCents: number,
): Promise<void> {
  const account = await ensureAccount(client, playerId)
  if ((await ledgerAmount(client, `escrow:${entryId}`)) !== null) return
  if (account.balanceCents < stakeCents) {
    throw new RealtimeError(409, 'insufficient FPUSD balance')
  }
  const balanceCents = account.balanceCents - stakeCents
  const escrowCents = account.escrowCents + stakeCents
  const posted = await postLedger(client, {
    playerId,
    kind: 'escrow',
    amountCents: -stakeCents,
    balanceAfterCents: balanceCents,
    escrowAfterCents: escrowCents,
    idempotencyKey: `escrow:${entryId}`,
    entryId,
  })
  if (posted) await setAccount(client, playerId, balanceCents, escrowCents)
}

/**
 * Refund an entry's escrow in full (idempotency refund:<entryId>). No-op
 * when the entry never escrowed (pre-ledger), was already refunded, or its
 * room already paid out / consumed the escrow.
 */
async function refundEscrow(
  client: PoolClient,
  playerId: string,
  entryId: string,
  roomId?: string | null,
): Promise<void> {
  const account = await ensureAccount(client, playerId)
  const escrowed = await ledgerAmount(client, `escrow:${entryId}`)
  if (escrowed === null) return
  if ((await ledgerAmount(client, `refund:${entryId}`)) !== null) return
  const room = roomId ?? (await entryRoomId(client, entryId))
  if (room) {
    if ((await ledgerAmount(client, `payout:${room}`)) !== null) return
    if ((await ledgerAmount(client, `escrow-consume:${room}:${playerId}`)) !== null) return
  }
  const amountCents = Math.abs(escrowed)
  const legacy = await isLegacyEscrow(client, playerId, entryId)
  const balanceCents = account.balanceCents + (legacy ? 0 : amountCents)
  const practiceCents = account.practiceCents + (legacy ? amountCents : 0)
  const escrowCents = account.escrowCents - Math.min(amountCents, account.escrowCents)
  const posted = await postLedger(client, {
    playerId,
    kind: 'refund',
    amountCents,
    balanceAfterCents: balanceCents,
    escrowAfterCents: escrowCents,
    idempotencyKey: `refund:${entryId}`,
    roomId: room,
    entryId,
  })
  if (posted) await setAccount(client, playerId, balanceCents, escrowCents, practiceCents)
}

async function isLegacyEscrow(
  client: PoolClient,
  playerId: string,
  entryId: string | null,
): Promise<boolean> {
  if (!entryId) return false
  const { rows } = await client.query<{ legacy: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM rt_ledger e
       JOIN rt_ledger m ON m.idempotency_key = $2
       WHERE e.idempotency_key = $1 AND e.created_at < m.created_at
         AND EXISTS (SELECT 1 FROM rt_ledger g WHERE g.idempotency_key = $3)
     ) AS legacy`,
    [`escrow:${entryId}`, `economy-v2:${playerId}`, `grant:${playerId}`],
  )
  return Boolean(rows[0]?.legacy)
}

async function entryRoomId(client: PoolClient, entryId: string): Promise<string | null> {
  const { rows } = await client.query<{ room_id: string | null }>(
    'SELECT room_id FROM rt_queue_entries WHERE id = $1',
    [entryId],
  )
  return rows[0]?.room_id ?? null
}

/** Refund every not-yet-settled entry of a room (room cancelled). */
async function refundRoomEntries(client: PoolClient, roomId: string): Promise<void> {
  const { rows } = await client.query<{ id: string; player_id: string }>(
    `SELECT id, player_id FROM rt_queue_entries
     WHERE room_id = $1 AND status IN ('matched','waiting') ORDER BY player_id`,
    [roomId],
  )
  for (const row of rows) await refundEscrow(client, row.player_id, row.id, roomId)
}

/**
 * Settle a finished room: consume every participant's escrowed stake into
 * the pool, credit the champion the payout, and book the house fee
 * (player_id NULL). All idempotency-keyed, so a repeat settle moves nothing.
 * Caller must hold the room row lock (finishMatch contract).
 */
async function settleRoom(
  client: PoolClient,
  room: { id: string; mode: RealtimeMode; seats: number; stake: number },
  winnerId: string,
): Promise<void> {
  const stakeCents = room.stake * 100
  const { feeCents, payoutCents } = poolCentsFor(room.mode, room.seats, room.stake)
  const { rows: participants } = await client.query<{ player_id: string; entry_id: string | null }>(
    `SELECT rp.player_id,
            (SELECT q.id FROM rt_queue_entries q
              WHERE q.room_id = rp.room_id AND q.player_id = rp.player_id
              ORDER BY q.created_at DESC LIMIT 1) AS entry_id
     FROM rt_room_players rp WHERE rp.room_id = $1 ORDER BY rp.player_id`,
    [room.id],
  )
  // Lock accounts in player_id order to keep concurrent settles deadlock-free.
  for (const participant of participants) {
    const account = await ensureAccount(client, participant.player_id)
    const consumed = Math.min(stakeCents, account.escrowCents)
    const escrowCents = account.escrowCents - consumed
    const posted = await postLedger(client, {
      playerId: participant.player_id,
      kind: 'escrow_consume',
      amountCents: -consumed,
      balanceAfterCents: account.balanceCents,
      escrowAfterCents: escrowCents,
      idempotencyKey: `escrow-consume:${room.id}:${participant.player_id}`,
      roomId: room.id,
      entryId: participant.entry_id,
    })
    if (posted) await setAccount(client, participant.player_id, account.balanceCents, escrowCents)
  }
  const winner = await ensureAccount(client, winnerId)
  const winnerEntry = participants.find((row) => row.player_id === winnerId)?.entry_id ?? null
  const legacyWinner = await isLegacyEscrow(client, winnerId, winnerEntry)
  const creditedCents = legacyWinner ? Math.max(0, payoutCents - stakeCents) : payoutCents
  const practiceCents = winner.practiceCents + (legacyWinner ? stakeCents : 0)
  const balanceCents = winner.balanceCents + creditedCents
  const paid = await postLedger(client, {
    playerId: winnerId,
    kind: 'payout',
    amountCents: creditedCents,
    balanceAfterCents: balanceCents,
    escrowAfterCents: winner.escrowCents,
    idempotencyKey: `payout:${room.id}`,
    roomId: room.id,
    entryId: winnerEntry,
  })
  if (paid) await setAccount(client, winnerId, balanceCents, winner.escrowCents, practiceCents)
  await postLedger(client, {
    playerId: null,
    kind: 'fee',
    amountCents: feeCents,
    balanceAfterCents: null,
    escrowAfterCents: null,
    idempotencyKey: `fee:${room.id}`,
    roomId: room.id,
  })
}

/**
 * Lazy settle for a room that finished before the ledger existed (or whose
 * settle was somehow missed): idempotency keys make this a no-op once paid.
 * Caller must hold the room row lock.
 */
async function settleIfFinished(
  client: PoolClient,
  room: { id: string; mode: RealtimeMode; seats: number; stake: number; status: string; champion_player_id: string | null },
): Promise<void> {
  if (room.status !== 'finished' || !room.champion_player_id) return
  if ((await ledgerAmount(client, `payout:${room.id}`)) !== null) return
  await settleRoom(client, room, room.champion_player_id)
}

// ---------------------------------------------------------------------------
// Match resolution / bracket advancement. All functions assume the caller
// holds a transaction and has locked the room row FOR UPDATE, which
// serializes every mutation of that room (score, finish, leave, sweep).
// ---------------------------------------------------------------------------

interface RoomRow {
  id: string
  game: RealtimeGame
  mode: RealtimeMode
  seats: number
  stake: number
  status: string
  champion_player_id: string | null
}

interface MatchRow {
  id: string
  room_id: string
  round: number
  slot: number
  player_a: string | null
  player_b: string | null
  score_a: number | null
  score_b: number | null
  final_a: boolean
  final_b: boolean
  final_a_at: Date | null
  final_b_at: Date | null
  status: string
  winner_player_id: string | null
  starts_at: Date | null
  ends_at: Date | null
}

async function lockRoom(client: PoolClient, roomId: string): Promise<RoomRow | null> {
  const { rows } = await client.query<RoomRow>('SELECT * FROM rt_rooms WHERE id = $1 FOR UPDATE', [roomId])
  return rows[0] ?? null
}

async function markEntryDone(client: PoolClient, playerId: string, roomId: string): Promise<void> {
  await client.query(
    `UPDATE rt_queue_entries SET status = 'done', updated_at = now()
     WHERE player_id = $1 AND room_id = $2 AND status = 'matched'`,
    [playerId, roomId],
  )
}

/**
 * Finish a match with a decided winner, eliminate the loser, and advance the
 * winner: champion if this was the final round, otherwise into the next
 * round's slot (starting that match once both players are present, or
 * auto-advancing again if the waiting opponent already forfeited).
 */
async function finishMatch(
  client: PoolClient,
  room: RoomRow,
  match: MatchRow,
  winnerId: string,
  reason: string,
): Promise<void> {
  const loserId = match.player_a === winnerId ? match.player_b : match.player_a
  await client.query(
    `UPDATE rt_matches SET status = 'finished', winner_player_id = $2, reason = $3,
       finished_at = now() WHERE id = $1`,
    [match.id, winnerId, reason],
  )
  if (loserId) {
    await client.query(
      `UPDATE rt_room_players SET status = 'eliminated' WHERE room_id = $1 AND player_id = $2`,
      [room.id, loserId],
    )
    await markEntryDone(client, loserId, room.id)
  }

  const totalRounds = Math.log2(room.seats)
  if (match.round >= totalRounds) {
    await client.query(
      `UPDATE rt_room_players SET status = 'champion' WHERE room_id = $1 AND player_id = $2`,
      [room.id, winnerId],
    )
    await client.query(
      `UPDATE rt_rooms SET status = 'finished', champion_player_id = $2, finished_at = now()
       WHERE id = $1`,
      [room.id, winnerId],
    )
    await markEntryDone(client, winnerId, room.id)
    // Champion decided (arena final or 1v1): settle escrow -> payout + fee
    // atomically in this transaction.
    await settleRoom(client, room, winnerId)
    return
  }

  const nextRound = match.round + 1
  const nextSlot = Math.floor(match.slot / 2)
  const asA = match.slot % 2 === 0
  const { rows } = await client.query<MatchRow>(
    'SELECT * FROM rt_matches WHERE room_id = $1 AND round = $2 AND slot = $3 FOR UPDATE',
    [room.id, nextRound, nextSlot],
  )
  let next = rows[0]
  if (!next) {
    const inserted = await client.query<MatchRow>(
      `INSERT INTO rt_matches (id, room_id, round, slot, player_a, player_b)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [randomUUID(), room.id, nextRound, nextSlot, asA ? winnerId : null, asA ? null : winnerId],
    )
    next = inserted.rows[0]
  } else {
    const column = asA ? 'player_a' : 'player_b'
    const updated = await client.query<MatchRow>(
      `UPDATE rt_matches SET ${column} = $2 WHERE id = $1 RETURNING *`,
      [next.id, winnerId],
    )
    next = updated.rows[0]
  }

  if (next.player_a && next.player_b) {
    const opponentId = next.player_a === winnerId ? next.player_b : next.player_a
    const { rows: oppRows } = await client.query<{ status: string }>(
      'SELECT status FROM rt_room_players WHERE room_id = $1 AND player_id = $2',
      [room.id, opponentId],
    )
    if (oppRows[0] && oppRows[0].status !== 'active') {
      // Opponent forfeited while waiting for this slot: auto-advance.
      await finishMatch(client, room, next, winnerId, 'forfeit')
    } else {
      await client.query(
        `UPDATE rt_matches SET status = 'running',
           starts_at = now() + ($2 || ' seconds')::interval,
           ends_at = now() + ($3 || ' seconds')::interval
         WHERE id = $1`,
        [next.id, MATCH_COUNTDOWN_SECONDS, MATCH_COUNTDOWN_SECONDS + MATCH_DURATION_SECONDS],
      )
    }
  }
}

/** Decide a winner from scores: higher score, then earlier final, then seed. */
async function winnerByScore(client: PoolClient, room: RoomRow, match: MatchRow): Promise<string> {
  const a = match.player_a as string
  const b = match.player_b as string
  const scoreA = match.score_a ?? 0
  const scoreB = match.score_b ?? 0
  if (scoreA !== scoreB) return scoreA > scoreB ? a : b
  if (match.final_a !== match.final_b) return match.final_a ? a : b
  if (match.final_a_at && match.final_b_at && match.final_a_at.getTime() !== match.final_b_at.getTime()) {
    return match.final_a_at < match.final_b_at ? a : b
  }
  const { rows } = await client.query<{ player_id: string; seed: number }>(
    'SELECT player_id, seed FROM rt_room_players WHERE room_id = $1 AND player_id IN ($2, $3)',
    [room.id, a, b],
  )
  const seedOf = (id: string) => rows.find((r) => r.player_id === id)?.seed ?? Number.MAX_SAFE_INTEGER
  return seedOf(a) <= seedOf(b) ? a : b
}

/**
 * Lazy resolution sweep for one room: any running match that has timed out,
 * or where a player has been silent longer than the heartbeat timeout after
 * the start, is decided now. There is no background worker on serverless;
 * resolution happens on the next poll/action by anyone in the room.
 */
async function resolveRoom(client: PoolClient, room: RoomRow): Promise<void> {
  if (room.status !== 'running') return
  const { rows: matches } = await client.query<MatchRow>(
    `SELECT * FROM rt_matches WHERE room_id = $1 AND status = 'running' ORDER BY round, slot FOR UPDATE`,
    [room.id],
  )
  const now = Date.now()
  for (const match of matches) {
    if (!match.player_a || !match.player_b || !match.starts_at || !match.ends_at) continue
    // A match may have been finished by an earlier iteration's advancement.
    const { rows: fresh } = await client.query<{ status: string }>(
      'SELECT status FROM rt_matches WHERE id = $1',
      [match.id],
    )
    if (fresh[0]?.status !== 'running') continue

    const { rows: beats } = await client.query<{ id: string; last_heartbeat_at: Date }>(
      'SELECT id, last_heartbeat_at FROM rt_players WHERE id IN ($1, $2)',
      [match.player_a, match.player_b],
    )
    const stale = (id: string) => {
      const row = beats.find((r) => r.id === id)
      return !row || now - new Date(row.last_heartbeat_at).getTime() > HEARTBEAT_TIMEOUT_SECONDS * 1000
    }
    const started = now >= new Date(match.starts_at).getTime()
    const timedOut = now > new Date(match.ends_at).getTime() + FINISH_GRACE_SECONDS * 1000
    const bothFinal = match.final_a && match.final_b

    if (bothFinal) {
      await finishMatch(client, room, match, await winnerByScore(client, room, match), 'score')
    } else if (started && stale(match.player_a) && !stale(match.player_b)) {
      await finishMatch(client, room, match, match.player_b, 'forfeit_disconnect')
    } else if (started && stale(match.player_b) && !stale(match.player_a)) {
      await finishMatch(client, room, match, match.player_a, 'forfeit_disconnect')
    } else if (timedOut) {
      await finishMatch(client, room, match, await winnerByScore(client, room, match), 'timeout')
    }
  }
}

// ---------------------------------------------------------------------------
// State projection: one shape returned by every action.
// ---------------------------------------------------------------------------

async function buildState(
  client: PoolClient,
  player: PlayerRow,
  playerToken?: string,
): Promise<RealtimeState> {
  const entry = await latestEntry(client, player.id)
  const account = await accountForState(client, player.id)
  const base: RealtimeState = {
    playerId: player.id,
    ...(playerToken ? { playerToken } : {}),
    name: player.name,
    status: 'idle',
    queuePosition: null,
    roomId: null,
    game: entry?.game ?? null,
    mode: entry?.mode ?? null,
    stake: entry?.stake ?? null,
    seats: entry?.seats ?? null,
    room: null,
    match: null,
    myScore: null,
    opponentScore: null,
    bracket: null,
    championName: null,
    balance: account.balanceCents / 100,
    practiceBalance: account.practiceCents / 100,
    escrow: account.escrowCents / 100,
    payout: null,
    result: null,
    serverNow: new Date().toISOString(),
  }
  if (!entry || entry.status === 'cancelled') return base

  if (entry.status === 'waiting') {
    const { rows } = await client.query<{ position: string }>(
      `SELECT COUNT(*) + 1 AS position FROM rt_queue_entries
       WHERE game = $1 AND mode = $2 AND seats = $3 AND stake = $4
         AND status = 'waiting' AND (created_at, id) < ($5, $6)`,
      [entry.game, entry.mode, entry.seats, entry.stake, entry.created_at, entry.id],
    )
    return { ...base, status: 'queued', queuePosition: Number(rows[0].position) }
  }

  if (!entry.room_id) return base
  const { rows: roomRows } = await client.query<RoomRow>('SELECT * FROM rt_rooms WHERE id = $1', [
    entry.room_id,
  ])
  const room = roomRows[0]
  if (!room) return base

  const { rows: members } = await client.query<{
    player_id: string
    seed: number
    status: string
    name: string
  }>(
    `SELECT rp.player_id, rp.seed, rp.status, p.name
     FROM rt_room_players rp JOIN rt_players p ON p.id = rp.player_id
     WHERE rp.room_id = $1 ORDER BY rp.seed`,
    [room.id],
  )
  const me = members.find((m) => m.player_id === player.id)
  const nameOf = (id: string | null) =>
    id ? (members.find((m) => m.player_id === id)?.name ?? null) : null

  const { rows: matchRows } = await client.query<MatchRow>(
    'SELECT * FROM rt_matches WHERE room_id = $1 ORDER BY round, slot',
    [room.id],
  )
  const rounds = new Map<number, BracketMatchSummary[]>()
  for (const m of matchRows) {
    const list = rounds.get(m.round) ?? []
    list.push({
      slot: m.slot,
      playerA: nameOf(m.player_a),
      playerB: nameOf(m.player_b),
      scoreA: m.score_a,
      scoreB: m.score_b,
      winner: nameOf(m.winner_player_id),
      status: m.status as BracketMatchSummary['status'],
    })
    rounds.set(m.round, list)
  }

  const myMatch =
    matchRows
      .filter(
        (m) =>
          (m.player_a === player.id || m.player_b === player.id) &&
          (m.status === 'running' || m.status === 'pending'),
      )
      .sort((x, y) => y.round - x.round)[0] ?? null

  let status: RealtimeStatus
  if (me?.status === 'champion') status = 'champion'
  else if (me?.status === 'eliminated') status = 'eliminated'
  else if (room.status === 'filling') status = 'queued'
  else if (myMatch?.status === 'running') status = 'matched'
  else status = 'waiting_round'

  const iAmA = myMatch?.player_a === player.id
  const finished = room.status === 'finished'
  const isChampion = finished && room.champion_player_id === player.id
  let payout: number | null = null
  if (isChampion) {
    const credited = await ledgerAmount(client, `payout:${room.id}`)
    payout =
      credited !== null ? credited / 100 : poolCentsFor(room.mode, room.seats, room.stake).payoutCents / 100
  }
  const result: RealtimeState['result'] =
    finished && me ? (isChampion ? 'win' : 'loss') : null
  // Terminal rooms have no running match; surface the last match's scores.
  const scoreMatch =
    myMatch ??
    matchRows
      .filter((m) => m.player_a === player.id || m.player_b === player.id)
      .sort((x, y) => y.round - x.round)[0] ??
    null
  const scoreIAmA = scoreMatch?.player_a === player.id
  return {
    ...base,
    status,
    roomId: room.id,
    game: room.game,
    mode: room.mode,
    stake: room.stake,
    seats: room.seats,
    room: { filled: members.length, seats: room.seats, status: room.status },
    match: myMatch
      ? {
          id: myMatch.id,
          round: myMatch.round,
          opponentName: nameOf(iAmA ? myMatch.player_b : myMatch.player_a),
          startsAt: myMatch.starts_at ? new Date(myMatch.starts_at).toISOString() : null,
          endsAt: myMatch.ends_at ? new Date(myMatch.ends_at).toISOString() : null,
          pool: poolFor(room.mode, room.seats, room.stake),
        }
      : null,
    myScore: scoreMatch ? (scoreIAmA ? scoreMatch.score_a : scoreMatch.score_b) : null,
    opponentScore: scoreMatch ? (scoreIAmA ? scoreMatch.score_b : scoreMatch.score_a) : null,
    bracket:
      matchRows.length > 0
        ? { rounds: [...rounds.entries()].map(([round, matches]) => ({ round, matches })) }
        : null,
    championName: nameOf(room.champion_player_id),
    payout,
    result,
  }
}

/** Lock + lazily resolve the player's current room, if any. */
async function resolveCurrentRoom(client: PoolClient, playerId: string): Promise<void> {
  const entry = await latestEntry(client, playerId)
  if (entry?.room_id && (entry.status === 'matched' || entry.status === 'done')) {
    const room = await lockRoom(client, entry.room_id)
    if (room) {
      await resolveRoom(client, room)
      const fresh = await lockRoom(client, entry.room_id)
      if (fresh) await settleIfFinished(client, fresh)
    }
  }
}

// ---------------------------------------------------------------------------
// Public actions
// ---------------------------------------------------------------------------

/**
 * Reuse the player behind a known token, otherwise mint a fresh player.
 * Only the SHA-256 hash of the token is stored. `name` undefined keeps the
 * stored name (new players default to 'Frog').
 */
async function resolveIdentity(
  client: PoolClient,
  playerToken: unknown,
  name?: string,
): Promise<{ player: PlayerRow; token: string }> {
  if (typeof playerToken === 'string' && playerToken.length >= 16) {
    const { rows } = await client.query<PlayerRow>(
      'SELECT id, name, last_heartbeat_at FROM rt_players WHERE token_hash = $1',
      [hashToken(playerToken)],
    )
    if (rows[0]) {
      let player = rows[0]
      if (name !== undefined && player.name !== name) {
        await client.query('UPDATE rt_players SET name = $2 WHERE id = $1', [player.id, name])
        player = { ...player, name }
      }
      await touchHeartbeat(client, player.id)
      return { player, token: playerToken }
    }
  }
  const token = randomBytes(32).toString('base64url')
  const inserted = await client.query<PlayerRow>(
    `INSERT INTO rt_players (id, token_hash, name) VALUES ($1, $2, $3)
     RETURNING id, name, last_heartbeat_at`,
    [randomUUID(), hashToken(token), name ?? 'Frog'],
  )
  return { player: inserted.rows[0], token }
}

export interface AccountInput {
  playerToken?: unknown
  token?: unknown
  name?: unknown
}

/** Create/reuse the player, ensure earned FPUSD + practice chips, return state. */
export async function accountRealtime(input: AccountInput): Promise<RealtimeState> {
  const name =
    typeof input.name === 'string' && input.name.trim().length > 0
      ? sanitizeName(input.name)
      : undefined
  return inTransaction(async (client) => {
    const { player, token } = await resolveIdentity(client, input.playerToken ?? input.token, name)
    await ensureAccount(client, player.id)
    await resolveCurrentRoom(client, player.id)
    return buildState(client, player, token)
  })
}

export interface AdventureInput {
  token?: unknown
  playerToken?: unknown
  game: unknown
  level: unknown
  /** Ignored: the reward is always taken from the server level table. */
  reward?: unknown
  name?: unknown
}

/**
 * Credit an Adventure level-clear reward from the server-side level table
 * (adventureLevel), never the client-supplied amount. Idempotent per
 * player+game+level (adventure:<playerId>:<game>:<level>); a repeat claim
 * credits 0. A missing/unknown token mints a player like join does.
 */
export async function adventureRealtime(input: AdventureInput): Promise<RealtimeState> {
  if (!REALTIME_GAMES.includes(input.game as RealtimeGame)) {
    throw new RealtimeError(400, `game must be one of ${REALTIME_GAMES.join('|')}`)
  }
  if (
    typeof input.level !== 'number' ||
    !Number.isInteger(input.level) ||
    input.level < 1 ||
    input.level > 50
  ) {
    throw new RealtimeError(400, 'level must be an integer between 1 and 50')
  }
  const game = input.game as RealtimeGame
  const level = input.level
  const tableRewardCents = Math.round(adventureLevel(game, level).reward * 100)
  const name =
    typeof input.name === 'string' && input.name.trim().length > 0
      ? sanitizeName(input.name)
      : undefined
  return inTransaction(async (client) => {
    const { player, token } = await resolveIdentity(client, input.token ?? input.playerToken, name)
    const account = await ensureAccount(client, player.id)
    const { rows: progress } = await client.query<{ max_level: number }>(
      `SELECT COALESCE(MAX(split_part(idempotency_key, ':', 4)::integer), 0) AS max_level
       FROM rt_ledger
       WHERE player_id = $1 AND kind = 'adventure'
         AND split_part(idempotency_key, ':', 3) = $2`,
      [player.id, game],
    )
    if (level > Number(progress[0]?.max_level ?? 0) + 1) {
      throw new RealtimeError(409, 'clear the previous Adventure level first')
    }
    const { rows: caps } = await client.query<{ adventure_cents: string; daily_cents: string }>(
      `SELECT
         COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'adventure'), 0)::text AS adventure_cents,
         COALESCE(SUM(amount_cents), 0)::text AS daily_cents
       FROM rt_ledger
       WHERE player_id = $1
         AND kind IN ('adventure','quest')
         AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`,
      [player.id],
    )
    const rewardCents = Math.max(0, Math.min(
      tableRewardCents,
      ADVENTURE_DAILY_CAP_FPUSD * 100 - Number(caps[0]?.adventure_cents ?? 0),
      DAILY_QUEST_CAP_FPUSD * 100 - Number(caps[0]?.daily_cents ?? 0),
    ))
    const balanceCents = account.balanceCents + rewardCents
    const posted = rewardCents > 0 && await postLedger(client, {
      playerId: player.id,
      kind: 'adventure',
      amountCents: rewardCents,
      balanceAfterCents: balanceCents,
      escrowAfterCents: account.escrowCents,
      idempotencyKey: `adventure:${player.id}:${game}:${level}`,
    })
    if (posted) await setAccount(client, player.id, balanceCents, account.escrowCents)
    const state = await buildState(client, player, token)
    return { ...state, adventureReward: posted ? rewardCents / 100 : 0 }
  })
}

export interface JoinInput {
  game: unknown
  mode: unknown
  seats?: unknown
  stake: unknown
  name: unknown
  playerToken?: unknown
}

export async function joinRealtime(input: JoinInput): Promise<RealtimeState> {
  if (!REALTIME_GAMES.includes(input.game as RealtimeGame)) {
    throw new RealtimeError(400, `game must be one of ${REALTIME_GAMES.join('|')}`)
  }
  if (!REALTIME_MODES.includes(input.mode as RealtimeMode)) {
    throw new RealtimeError(400, `mode must be one of ${REALTIME_MODES.join('|')}`)
  }
  const game = input.game as RealtimeGame
  const mode = input.mode as RealtimeMode
  const stake = validateStake(input.stake)
  let seats = 2
  if (mode === 'arena') {
    if (!ARENA_SEATS.includes(input.seats as (typeof ARENA_SEATS)[number])) {
      throw new RealtimeError(400, `arena seats must be one of ${ARENA_SEATS.join('|')}`)
    }
    seats = input.seats as number
  }
  const name = sanitizeName(input.name)

  return inTransaction(async (client) => {
    const { player, token } = await resolveIdentity(client, input.playerToken, name)

    // Lock order everywhere in join: player, then bucket, then room rows.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`rt:player:${player.id}`])
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `rt:${game}:${mode}:${seats}:${stake}`,
    ])

    // Idempotent re-join: already queued in this bucket or active in a room
    // returns the current state instead of double-queueing.
    const existing = await latestEntry(client, player.id)
    if (existing?.status === 'waiting') {
      if (
        existing.game === game &&
        existing.mode === mode &&
        existing.seats === seats &&
        existing.stake === stake
      ) {
        return buildState(client, player, token)
      }
      await client.query(
        `UPDATE rt_queue_entries SET status = 'cancelled', updated_at = now() WHERE id = $1`,
        [existing.id],
      )
      // Bucket switch: refund the old entry's escrow before debiting anew.
      await refundEscrow(client, player.id, existing.id, existing.room_id)
    } else if (existing?.status === 'matched' && existing.room_id) {
      const room = await lockRoom(client, existing.room_id)
      if (room) {
        await resolveRoom(client, room)
        const fresh = await lockRoom(client, existing.room_id)
        if (fresh) await settleIfFinished(client, fresh)
      }
      const { rows } = await client.query<{ status: string }>(
        'SELECT status FROM rt_room_players WHERE room_id = $1 AND player_id = $2',
        [existing.room_id, player.id],
      )
      if (rows[0]?.status === 'active') return buildState(client, player, token)
    }

    // Drop ghost queue entries (no heartbeat) so nobody pairs with a tab
    // that was closed while waiting, refunding each ghost's escrow.
    const { rows: ghostEntries } = await client.query<{ id: string; player_id: string }>(
      `SELECT q.id, q.player_id FROM rt_queue_entries q
       JOIN rt_players p ON p.id = q.player_id
       WHERE q.status = 'waiting'
         AND q.game = $1 AND q.mode = $2 AND q.seats = $3 AND q.stake = $4
         AND q.player_id <> $5
         AND p.last_heartbeat_at < now() - ($6 || ' seconds')::interval
       ORDER BY q.player_id
       FOR UPDATE OF q`,
      [game, mode, seats, stake, player.id, QUEUE_STALE_SECONDS],
    )
    for (const ghost of ghostEntries) {
      await client.query(
        `UPDATE rt_queue_entries SET status = 'cancelled', updated_at = now() WHERE id = $1`,
        [ghost.id],
      )
      await refundEscrow(client, ghost.player_id, ghost.id, null)
    }

    // Debit the stake into escrow before the entry exists; insufficient
    // balance aborts the whole join (including any bucket-switch refund).
    const entryId = randomUUID()
    await debitEscrow(client, player.id, entryId, stake * 100)
    await client.query(
      `INSERT INTO rt_queue_entries (id, player_id, game, mode, seats, stake)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [entryId, player.id, game, mode, seats, stake],
    )

    if (mode === '1v1') {
      const { rows: waiting } = await client.query<EntryRow>(
        `SELECT * FROM rt_queue_entries
         WHERE game = $1 AND mode = '1v1' AND stake = $2 AND status = 'waiting'
           AND player_id <> $3
         ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED`,
        [game, stake, player.id],
      )
      const opponent = waiting[0]
      if (opponent) {
        const roomId = randomUUID()
        await client.query(
          `INSERT INTO rt_rooms (id, game, mode, seats, stake, status, started_at)
           VALUES ($1, $2, '1v1', 2, $3, 'running', now())`,
          [roomId, game, stake],
        )
        await client.query(
          `INSERT INTO rt_room_players (room_id, player_id, seed) VALUES ($1, $2, 1), ($1, $3, 2)`,
          [roomId, opponent.player_id, player.id],
        )
        await client.query(
          `INSERT INTO rt_matches (id, room_id, round, slot, player_a, player_b, status, starts_at, ends_at)
           VALUES ($1, $2, 1, 0, $3, $4, 'running',
             now() + ($5 || ' seconds')::interval,
             now() + ($6 || ' seconds')::interval)`,
          [
            randomUUID(),
            roomId,
            opponent.player_id,
            player.id,
            MATCH_COUNTDOWN_SECONDS,
            MATCH_COUNTDOWN_SECONDS + MATCH_DURATION_SECONDS,
          ],
        )
        await client.query(
          `UPDATE rt_queue_entries SET status = 'matched', room_id = $2, updated_at = now()
           WHERE id IN ($1, $3)`,
          [opponent.id, roomId, entryId],
        )
      }
      return buildState(client, player, token)
    }

    // Arena: join the oldest filling room for this bucket, or open one.
    const { rows: roomRows } = await client.query<RoomRow>(
      `SELECT r.* FROM rt_rooms r
       WHERE r.game = $1 AND r.mode = 'arena' AND r.seats = $2 AND r.stake = $3
         AND r.status = 'filling'
         AND (SELECT COUNT(*) FROM rt_room_players rp WHERE rp.room_id = r.id) < r.seats
       ORDER BY r.created_at ASC LIMIT 1 FOR UPDATE OF r`,
      [game, seats, stake],
    )
    let room = roomRows[0]
    if (!room) {
      const inserted = await client.query<RoomRow>(
        `INSERT INTO rt_rooms (id, game, mode, seats, stake) VALUES ($1, $2, 'arena', $3, $4)
         RETURNING *`,
        [randomUUID(), game, seats, stake],
      )
      room = inserted.rows[0]
    } else {
      // Evict ghosts from the filling room before taking a seat.
      const { rows: ghosts } = await client.query<{ player_id: string }>(
        `DELETE FROM rt_room_players rp USING rt_players p
         WHERE rp.room_id = $1 AND p.id = rp.player_id AND rp.player_id <> $2
           AND p.last_heartbeat_at < now() - ($3 || ' seconds')::interval
         RETURNING rp.player_id`,
        [room.id, player.id, QUEUE_STALE_SECONDS],
      )
      for (const ghost of ghosts) {
        const { rows: ghostEntries } = await client.query<{ id: string }>(
          `UPDATE rt_queue_entries SET status = 'cancelled', updated_at = now()
           WHERE player_id = $1 AND room_id = $2 AND status = 'matched'
           RETURNING id`,
          [ghost.player_id, room.id],
        )
        for (const ghostEntry of ghostEntries) {
          await refundEscrow(client, ghost.player_id, ghostEntry.id, room.id)
        }
      }
    }

    const { rows: seedRows } = await client.query<{ seed: number }>(
      'SELECT seed FROM rt_room_players WHERE room_id = $1',
      [room.id],
    )
    const taken = new Set(seedRows.map((r) => r.seed))
    let seed = 1
    while (taken.has(seed)) seed += 1
    await client.query(
      'INSERT INTO rt_room_players (room_id, player_id, seed) VALUES ($1, $2, $3)',
      [room.id, player.id, seed],
    )
    await client.query(
      `UPDATE rt_queue_entries SET status = 'matched', room_id = $2, updated_at = now() WHERE id = $1`,
      [entryId, room.id],
    )

    if (taken.size + 1 >= seats) {
      // Room full: build round 1 with standard seeding (1 vs last, 2 vs
      // second-last, ...). All round-1 matches share the same start time.
      const { rows: members } = await client.query<{ player_id: string; seed: number }>(
        'SELECT player_id, seed FROM rt_room_players WHERE room_id = $1 ORDER BY seed',
        [room.id],
      )
      await client.query(
        `UPDATE rt_rooms SET status = 'running', started_at = now() WHERE id = $1`,
        [room.id],
      )
      for (let slot = 0; slot < seats / 2; slot += 1) {
        await client.query(
          `INSERT INTO rt_matches (id, room_id, round, slot, player_a, player_b, status, starts_at, ends_at)
           VALUES ($1, $2, 1, $3, $4, $5, 'running',
             now() + ($6 || ' seconds')::interval,
             now() + ($7 || ' seconds')::interval)`,
          [
            randomUUID(),
            room.id,
            slot,
            members[slot].player_id,
            members[seats - 1 - slot].player_id,
            MATCH_COUNTDOWN_SECONDS,
            MATCH_COUNTDOWN_SECONDS + MATCH_DURATION_SECONDS,
          ],
        )
      }
    }
    return buildState(client, player, token)
  })
}

export async function getRealtimeState(token: unknown): Promise<RealtimeState> {
  return inTransaction(async (client) => {
    const player = await playerByToken(client, token)
    await touchHeartbeat(client, player.id)
    await resolveCurrentRoom(client, player.id)
    return buildState(client, player)
  })
}

export async function heartbeatRealtime(token: unknown): Promise<RealtimeState> {
  return getRealtimeState(token)
}

/**
 * Anti-cheat score chain: every accepted score/finish appends an
 * rt_score_events row hash-chained to the player's previous event in the
 * match (sha256(prevHash:matchId:playerId:seq:score)). A client-supplied
 * seq must strictly increase; aim/kart scores may drop only at a bounded rate (miss/crash) and may
 * rise at most perSecond*dt + base since the last event; trading equity
 * may move at most that much in either direction. Violations are 409 and
 * roll back, so a rejected score is never recorded. Without a seq the
 * server assigns last+1 and the same delta limits still apply.
 */
async function recordScoreEvent(
  client: PoolClient,
  game: RealtimeGame,
  match: MatchRow,
  playerId: string,
  score: number,
  rawSeq: unknown,
  elapsedSeconds: number,
): Promise<void> {
  let seq: number | null = null
  if (rawSeq !== undefined && rawSeq !== null) {
    if (typeof rawSeq !== 'number' || !Number.isInteger(rawSeq) || rawSeq < 0 || rawSeq > 2_147_483_647) {
      throw new RealtimeError(409, 'invalid score seq')
    }
    seq = rawSeq
  }
  const { rows } = await client.query<{
    seq: number
    score: number
    hash: string
    created_at: Date
  }>(
    `SELECT seq, score, hash, created_at FROM rt_score_events
     WHERE match_id = $1 AND player_id = $2 ORDER BY seq DESC LIMIT 1`,
    [match.id, playerId],
  )
  const last = rows[0] ?? null
  if (seq !== null && last && seq <= last.seq) {
    throw new RealtimeError(409, 'score seq must increase')
  }
  if (seq === null) seq = last ? last.seq + 1 : 1

  const prevScore = last ? last.score : game === 'trading' ? 200 : 0
  const dt = last
    ? Math.max(0, (Date.now() - new Date(last.created_at).getTime()) / 1000)
    : Math.max(0, elapsedSeconds)
  const limits = SCORE_DELTA_LIMITS[game]
  const maxDelta = limits.perSecond * dt + limits.base
  const delta = score - prevScore
  if (game === 'trading') {
    if (Math.abs(delta) > maxDelta + 0.01) {
      throw new RealtimeError(409, 'score change too large')
    }
  } else {
    // Legit decreases exist (aim miss -25, kart crash -200); bound the drop
    // rate instead of banning it, so final scores are never rejected.
    const maxDrop = (game === 'aim' ? 300 : 600) * dt + 300
    if (delta < -maxDrop - 0.01) throw new RealtimeError(409, 'score decrease too large')
    if (delta > maxDelta + 0.01) throw new RealtimeError(409, 'score increase too fast')
  }

  const prevHash = last?.hash ?? 'GENESIS'
  const hash = createHash('sha256')
    .update(`${prevHash}:${match.id}:${playerId}:${seq}:${score.toFixed(2)}`)
    .digest('hex')
  const inserted = await client.query(
    `INSERT INTO rt_score_events (id, match_id, player_id, seq, score, prev_hash, hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (match_id, player_id, seq) DO NOTHING RETURNING id`,
    [randomUUID(), match.id, playerId, seq, score, prevHash, hash],
  )
  if (inserted.rows.length === 0) throw new RealtimeError(409, 'score seq must increase')
}

async function submitScore(
  token: unknown,
  rawScore: unknown,
  final: boolean,
  rawSeq?: unknown,
): Promise<RealtimeState> {
  return inTransaction(async (client) => {
    const player = await playerByToken(client, token)
    await touchHeartbeat(client, player.id)
    const entry = await latestEntry(client, player.id)
    if (!entry?.room_id || entry.status !== 'matched') {
      throw new RealtimeError(409, 'player is not in a match')
    }
    const room = await lockRoom(client, entry.room_id)
    if (!room) throw new RealtimeError(409, 'room not found')
    await resolveRoom(client, room)

    const { rows } = await client.query<MatchRow>(
      `SELECT * FROM rt_matches WHERE room_id = $1
         AND (player_a = $2 OR player_b = $2) AND status IN ('running','finished')
       ORDER BY round DESC LIMIT 1 FOR UPDATE`,
      [room.id, player.id],
    )
    const match = rows[0]
    if (!match) throw new RealtimeError(409, 'no match to score')
    const iAmA = match.player_a === player.id

    // Idempotent finish: a repeated final submission never changes the
    // recorded score or re-decides the match.
    if (final && (iAmA ? match.final_a : match.final_b)) {
      return buildState(client, player)
    }
    if (match.status !== 'running' || !match.starts_at || !match.ends_at) {
      throw new RealtimeError(409, 'match is not running')
    }
    const now = Date.now()
    const startsAt = new Date(match.starts_at).getTime()
    const endsAt = new Date(match.ends_at).getTime()
    if (now < startsAt) throw new RealtimeError(409, 'match has not started yet')
    const grace = (final ? FINISH_GRACE_SECONDS : SCORE_GRACE_SECONDS) * 1000
    if (now > endsAt + grace) throw new RealtimeError(409, 'match window has closed')

    const elapsed = Math.min(MATCH_DURATION_SECONDS, (now - startsAt) / 1000)
    const score = clampScore(room.game, rawScore, elapsed)
    await recordScoreEvent(client, room.game, match, player.id, score, rawSeq, elapsed)
    const scoreColumn = iAmA ? 'score_a' : 'score_b'
    if (final) {
      const finalColumn = iAmA ? 'final_a' : 'final_b'
      const finalAtColumn = iAmA ? 'final_a_at' : 'final_b_at'
      await client.query(
        `UPDATE rt_matches SET ${scoreColumn} = $2, ${finalColumn} = TRUE, ${finalAtColumn} = now()
         WHERE id = $1`,
        [match.id, score],
      )
      // Both finals in -> decide immediately instead of waiting for timeout.
      await resolveRoom(client, room)
    } else {
      await client.query(`UPDATE rt_matches SET ${scoreColumn} = $2 WHERE id = $1`, [
        match.id,
        score,
      ])
    }
    return buildState(client, player)
  })
}

export function scoreRealtime(token: unknown, score: unknown, seq?: unknown): Promise<RealtimeState> {
  return submitScore(token, score, false, seq)
}

export function finishRealtime(token: unknown, score: unknown, seq?: unknown): Promise<RealtimeState> {
  return submitScore(token, score, true, seq)
}

export async function leaveRealtime(token: unknown): Promise<RealtimeState> {
  return inTransaction(async (client) => {
    const player = await playerByToken(client, token)
    await touchHeartbeat(client, player.id)
    const entry = await latestEntry(client, player.id)
    if (!entry || entry.status === 'cancelled' || entry.status === 'done') {
      return buildState(client, player)
    }
    if (entry.status === 'waiting') {
      await client.query(
        `UPDATE rt_queue_entries SET status = 'cancelled', updated_at = now() WHERE id = $1`,
        [entry.id],
      )
      await refundEscrow(client, player.id, entry.id, entry.room_id)
      return buildState(client, player)
    }
    if (!entry.room_id) return buildState(client, player)
    const room = await lockRoom(client, entry.room_id)
    if (!room) return buildState(client, player)

    if (room.status === 'filling') {
      await client.query('DELETE FROM rt_room_players WHERE room_id = $1 AND player_id = $2', [
        room.id,
        player.id,
      ])
      await client.query(
        `UPDATE rt_queue_entries SET status = 'cancelled', updated_at = now() WHERE id = $1`,
        [entry.id],
      )
      await refundEscrow(client, player.id, entry.id, room.id)
      const { rows } = await client.query<{ count: string }>(
        'SELECT COUNT(*) AS count FROM rt_room_players WHERE room_id = $1',
        [room.id],
      )
      if (Number(rows[0].count) === 0) {
        await client.query(`UPDATE rt_rooms SET status = 'cancelled' WHERE id = $1`, [room.id])
        await refundRoomEntries(client, room.id)
      }
      return buildState(client, player)
    }

    if (room.status === 'running') {
      const { rows } = await client.query<MatchRow>(
        `SELECT * FROM rt_matches WHERE room_id = $1
           AND (player_a = $2 OR player_b = $2) AND status IN ('running','pending')
         ORDER BY round DESC LIMIT 1 FOR UPDATE`,
        [room.id, player.id],
      )
      const match = rows[0]
      const opponentId = match
        ? match.player_a === player.id
          ? match.player_b
          : match.player_a
        : null
      if (match && opponentId) {
        await finishMatch(client, room, match, opponentId, 'forfeit_leave')
      } else {
        // Waiting for an opponent who has not advanced yet: mark eliminated;
        // finishMatch auto-advances the opponent into this slot later.
        await client.query(
          `UPDATE rt_room_players SET status = 'eliminated' WHERE room_id = $1 AND player_id = $2`,
          [room.id, player.id],
        )
        await markEntryDone(client, player.id, room.id)
      }
    }
    return buildState(client, player)
  })
}

export interface PackCheckInput {
  token?: unknown
  playerToken?: unknown
  wallet: unknown
  tier: unknown
}

/**
 * Mainnet pack voucher path is not live yet. This is the authoritative
 * pre-check that path must call before debiting FPUSD or issuing a voucher:
 * earned balance only (practice chips never count) and at most one pack
 * redemption per wallet per 30 days. It deliberately does not debit or
 * reserve while no mainnet voucher/claim contract is connected.
 */
export async function packCheckRealtime(input: PackCheckInput) {
  if (typeof input.wallet !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(input.wallet)) {
    throw new RealtimeError(400, 'wallet must be an EVM address')
  }
  if (typeof input.tier !== 'string' || !(input.tier in PACK_PRICES_FPUSD)) {
    throw new RealtimeError(400, 'tier must be Common, Rare, Epic, or Legendary')
  }
  const tier = input.tier as PackTier
  const price = PACK_PRICES_FPUSD[tier]
  return inTransaction(async (client) => {
    const { player, token } = await resolveIdentity(client, input.token ?? input.playerToken)
    const account = await ensureAccount(client, player.id)
    const { rows } = await client.query<{ created_at: Date }>(
      `SELECT created_at FROM rt_pack_redemptions
       WHERE lower(wallet) = lower($1) AND status <> 'cancelled'
         AND created_at > now() - ($2 || ' days')::interval
       ORDER BY created_at DESC LIMIT 1`,
      [input.wallet, PACK_REDEEM_LIMIT_DAYS],
    )
    const last = rows[0]?.created_at ? new Date(rows[0].created_at) : null
    const cooldownUntil = last
      ? new Date(last.getTime() + PACK_REDEEM_LIMIT_DAYS * 86_400_000).toISOString()
      : null
    const state = await buildState(client, player, token)
    return {
      ...state,
      pack: {
        tier,
        price,
        eligible: account.balanceCents >= price * 100 && !cooldownUntil,
        insufficientFpusd: account.balanceCents < price * 100,
        cooldownUntil,
        limitDays: PACK_REDEEM_LIMIT_DAYS,
        mainnetVoucherLive: false,
      },
    }
  })
}
