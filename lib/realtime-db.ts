import { Pool } from 'pg'

// Dedicated pool for the realtime matchmaking foundation. lib/db/index.ts
// keeps its own pool private (not exported), so realtime gets its own small
// pool against the same Neon DATABASE_URL. Cached on globalThis so dev HMR
// and warm serverless instances reuse connections instead of leaking them.
const globalForRealtimeDb = globalThis as typeof globalThis & { realtimeDbPool?: Pool }

export function getRealtimePool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured')
  }
  if (!globalForRealtimeDb.realtimeDbPool) {
    globalForRealtimeDb.realtimeDbPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
    })
  }
  return globalForRealtimeDb.realtimeDbPool
}
