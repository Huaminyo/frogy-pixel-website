import { and, eq, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { agentRegistry, whitelistApplications, whitelistReferrals } from '@/lib/db/schema'
import { WHITELIST_ALLOCATIONS } from '@/lib/whitelist'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const inviterApplication = alias(whitelistApplications, 'inviter_application')

export async function GET() {
  try {
    const [applications, referrals, agents] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` })
        .from(whitelistApplications)
        .where(eq(whitelistApplications.eligibility, 'eligible')),
      db.select({ count: sql<number>`count(*)::int` })
        .from(whitelistReferrals)
        .innerJoin(whitelistApplications, eq(whitelistApplications.id, whitelistReferrals.inviteeApplicationId))
        .innerJoin(inviterApplication, eq(inviterApplication.id, whitelistReferrals.inviterApplicationId))
        .where(and(
          eq(whitelistApplications.eligibility, 'eligible'),
          eq(inviterApplication.eligibility, 'eligible'),
        )),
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
