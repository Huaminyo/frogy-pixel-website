import { sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { agentRegistry, whitelistApplications, whitelistReferrals } from '@/lib/db/schema'
import { WHITELIST_ALLOCATIONS } from '@/lib/whitelist'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

export async function GET() {
  try {
    const [applications, referrals, agents] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(whitelistApplications),
      db.select({ count: sql<number>`count(*)::int` }).from(whitelistReferrals),
      db.select({ count: sql<number>`count(*)::int` }).from(agentRegistry).where(sql`${agentRegistry.status} = 'active'`),
    ])
    return NextResponse.json({
      whitelistApplications: Number(applications[0]?.count ?? 0),
      referralSignups: Number(referrals[0]?.count ?? 0),
      agentsRegistered: Number(agents[0]?.count ?? 0),
      allocations: WHITELIST_ALLOCATIONS,
    }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: 'Whitelist stats are unavailable.' }, { status: 503, headers: noStore })
  }
}
