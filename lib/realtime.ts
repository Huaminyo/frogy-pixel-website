import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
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
// Honest limits (see docs/GAME-MODES-REALTIME.md): FPUSD balances are still
// local to the browser, so stakes are recorded here but NOT escrowed on the
// server and payouts are computed but NOT credited server-side yet.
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

// Plausible score ceilings per game, derived from the client mechanics in
// components/play-game.tsx (trading: $200 portfolio for 60s; aim: max
// +200/hit; kart: distance + 150/coin + 300/shell). Scores are clamped to
// these bounds server-side; the client can never report above them.
const SCORE_BOUNDS: Record<RealtimeGame, { min: number; max: number; perSecond: number; base: number }> = {
  trading: { min: 0, max: 2_000, perSecond: Number.POSITIVE_INFINITY, base: 2_000 },
  aim: { min: 0, max: 30_000, perSecond: 600, base: 1_000 },
  kart: { min: 0, max: 20_000, perSecond: 900, base: 1_500 },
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
    myScore: myMatch ? (iAmA ? myMatch.score_a : myMatch.score_b) : null,
    opponentScore: myMatch ? (iAmA ? myMatch.score_b : myMatch.score_a) : null,
    bracket:
      matchRows.length > 0
        ? { rounds: [...rounds.entries()].map(([round, matches]) => ({ round, matches })) }
        : null,
    championName: nameOf(room.champion_player_id),
  }
}

/** Lock + lazily resolve the player's current room, if any. */
async function resolveCurrentRoom(client: PoolClient, playerId: string): Promise<void> {
  const entry = await latestEntry(client, playerId)
  if (entry?.room_id && entry.status === 'matched') {
    const room = await lockRoom(client, entry.room_id)
    if (room) await resolveRoom(client, room)
  }
}

// ---------------------------------------------------------------------------
// Public actions
// ---------------------------------------------------------------------------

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
    // Identity: reuse a known token, otherwise mint a fresh player. Only the
    // SHA-256 hash of the token is stored.
    let player: PlayerRow | null = null
    let token: string | null = null
    if (typeof input.playerToken === 'string' && input.playerToken.length >= 16) {
      const { rows } = await client.query<PlayerRow>(
        'SELECT id, name, last_heartbeat_at FROM rt_players WHERE token_hash = $1',
        [hashToken(input.playerToken)],
      )
      if (rows[0]) {
        player = rows[0]
        token = input.playerToken
      }
    }
    if (!player) {
      token = randomBytes(32).toString('base64url')
      const inserted = await client.query<PlayerRow>(
        `INSERT INTO rt_players (id, token_hash, name) VALUES ($1, $2, $3)
         RETURNING id, name, last_heartbeat_at`,
        [randomUUID(), hashToken(token), name],
      )
      player = inserted.rows[0]
    } else if (player.name !== name) {
      await client.query('UPDATE rt_players SET name = $2 WHERE id = $1', [player.id, name])
      player = { ...player, name }
    }
    await touchHeartbeat(client, player.id)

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
        return buildState(client, player, token as string)
      }
      await client.query(
        `UPDATE rt_queue_entries SET status = 'cancelled', updated_at = now() WHERE id = $1`,
        [existing.id],
      )
    } else if (existing?.status === 'matched' && existing.room_id) {
      const room = await lockRoom(client, existing.room_id)
      if (room) await resolveRoom(client, room)
      const { rows } = await client.query<{ status: string }>(
        'SELECT status FROM rt_room_players WHERE room_id = $1 AND player_id = $2',
        [existing.room_id, player.id],
      )
      if (rows[0]?.status === 'active') return buildState(client, player, token as string)
    }

    // Drop ghost queue entries (no heartbeat) so nobody pairs with a tab
    // that was closed while waiting.
    await client.query(
      `UPDATE rt_queue_entries q SET status = 'cancelled', updated_at = now()
       FROM rt_players p
       WHERE p.id = q.player_id AND q.status = 'waiting'
         AND q.game = $1 AND q.mode = $2 AND q.seats = $3 AND q.stake = $4
         AND q.player_id <> $5
         AND p.last_heartbeat_at < now() - ($6 || ' seconds')::interval`,
      [game, mode, seats, stake, player.id, QUEUE_STALE_SECONDS],
    )

    const entryId = randomUUID()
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
      return buildState(client, player, token as string)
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
        await client.query(
          `UPDATE rt_queue_entries SET status = 'cancelled', updated_at = now()
           WHERE player_id = $1 AND room_id = $2 AND status = 'matched'`,
          [ghost.player_id, room.id],
        )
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
    return buildState(client, player, token as string)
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

async function submitScore(token: unknown, rawScore: unknown, final: boolean): Promise<RealtimeState> {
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

export function scoreRealtime(token: unknown, score: unknown): Promise<RealtimeState> {
  return submitScore(token, score, false)
}

export function finishRealtime(token: unknown, score: unknown): Promise<RealtimeState> {
  return submitScore(token, score, true)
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
      const { rows } = await client.query<{ count: string }>(
        'SELECT COUNT(*) AS count FROM rt_room_players WHERE room_id = $1',
        [room.id],
      )
      if (Number(rows[0].count) === 0) {
        await client.query(`UPDATE rt_rooms SET status = 'cancelled' WHERE id = $1`, [room.id])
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
