import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from './schema'

const globalForDb = globalThis as typeof globalThis & { dbPool?: Pool }
const pool = globalForDb.dbPool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 })
if (process.env.NODE_ENV !== 'production') globalForDb.dbPool = pool

export const db = drizzle(pool, { schema })
