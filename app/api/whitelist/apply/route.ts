import { randomBytes, randomUUID } from 'node:crypto'
import { eq, or, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import {
  AgentApiError,
  apiErrorResponse,
  consumeRateLimit,
  getClientIp,
  getIpRateLimitKey,
  getUniqueViolationConstraint,
  isRecord,
  makeRateLimitKey,
  readJsonBody,
  requireJsonContentType,
  requireSameOrigin,
} from '@/lib/agent-api'
import { db } from '@/lib/db'
import { whitelistApplications, whitelistReferrals } from '@/lib/db/schema'
import {
  WHITELIST_ALLOCATIONS,
  buildReferralUrl,
  isGameCategory,
  normalizeEmail,
  normalizeReferralCodeInput,
} from '@/lib/whitelist'
import { normalizeWalletAddress, normalizeXUsername } from '@/lib/wallet-registration'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }
const applyRateLimit = 30

class ApplyError extends Error {
  constructor(readonly status: number, message: string, readonly field?: string) {
    super(message)
  }
}

function fail(status: number, message: string, field?: string) {
  return NextResponse.json({ error: message, ...(field ? { field } : {}) }, { status, headers: noStore })
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    requireJsonContentType(request)

    const rateKey = getIpRateLimitKey(request, 'whitelist-apply')
    if (!rateKey) throw new AgentApiError('Whitelist applications are unavailable.', 503)
    const limit = await consumeRateLimit(rateKey, applyRateLimit)
    if (!limit.allowed) {
      return NextResponse.json({ error: 'Too many whitelist attempts. Try again shortly.' }, {
        status: 429,
        headers: { ...noStore, 'Retry-After': String(limit.retryAfter) },
      })
    }

    const ip = getClientIp(request)
    if (!ip) throw new AgentApiError('Whitelist applications are unavailable.', 503)
    const ipHash = makeRateLimitKey('whitelist-ip-group', ip)
    if (!ipHash) throw new AgentApiError('Whitelist applications are unavailable.', 503)

    const body = await readJsonBody(request, 4096)
    if (!isRecord(body)) throw new ApplyError(400, 'Invalid whitelist application.')

    const email = normalizeEmail(body.email)
    if (!email) throw new ApplyError(400, 'Enter a valid email address.', 'email')

    const xUsername = normalizeXUsername(body.xUsername)
    if (!xUsername) throw new ApplyError(400, 'Enter a valid X username: 1-15 letters, numbers, or underscores.', 'xUsername')

    const walletAddress = normalizeWalletAddress(body.walletAddress)
    if (!walletAddress) {
      throw new ApplyError(400, 'Enter a valid EVM wallet address: 0x followed by 40 hex characters.', 'walletAddress')
    }

    // Game category and referral code are no longer asked. The legacy
    // category column is NOT NULL with a check constraint, so new rows keep
    // a neutral internal value that is never shown. Old clients that still
    // send a valid category or referral code keep working unchanged.
    const category = isGameCategory(body.category) ? body.category : 'trading-sim'
    const referralInput = normalizeReferralCodeInput(body.referralCode)
    const referredByCode = referralInput.state === 'valid' ? referralInput.code : null
    const tasks = isRecord(body.tasksAttested) ? body.tasksAttested : {}
    if (tasks.follow !== true || tasks.like !== true || tasks.repost !== true || tasks.reply !== true) {
      throw new ApplyError(400, 'Complete and confirm all four X tasks.', 'tasks')
    }
    const followClicked = true
    const origin = new URL(request.url).origin

    const rawDeviceSignal = typeof body.deviceSignal === 'string' ? body.deviceSignal.trim().slice(0, 1024) : ''
    const deviceHash = rawDeviceSignal.length >= 8 ? makeRateLimitKey('whitelist-device-group', rawDeviceSignal) : null
    if (rawDeviceSignal.length >= 8 && !deviceHash) {
      throw new AgentApiError('Whitelist applications are unavailable.', 503)
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(74201901)`)

      let inviter: { id: string } | null = null
      if (referredByCode) {
        const [found] = await tx.select({ id: whitelistApplications.id })
          .from(whitelistApplications)
          .where(eq(whitelistApplications.referralCode, referredByCode))
          .limit(1)
        inviter = found ?? null
      }

      const [identityMatch] = await tx.select({ id: whitelistApplications.id })
        .from(whitelistApplications)
        .where(or(
          eq(whitelistApplications.email, email),
          eq(whitelistApplications.xUsername, xUsername),
          eq(whitelistApplications.walletAddress, walletAddress),
        ))
        .limit(1)
      const [ipMatch] = await tx.select({ id: whitelistApplications.id })
        .from(whitelistApplications)
        .where(eq(whitelistApplications.ipHash, ipHash))
        .limit(1)
      const deviceMatch = deviceHash
        ? await tx.select({ id: whitelistApplications.id })
          .from(whitelistApplications)
          .where(eq(whitelistApplications.deviceHash, deviceHash))
          .limit(1)
        : []

      const eligibility = identityMatch || ipMatch || deviceMatch.length > 0 ? 'duplicate' : 'eligible'

      if (eligibility === 'eligible') {
        const [countRow] = await tx.select({ count: sql<number>`count(*)::int` })
          .from(whitelistApplications)
          .where(eq(whitelistApplications.eligibility, 'eligible'))
        if (Number(countRow?.count ?? 0) >= WHITELIST_ALLOCATIONS.game) {
          throw new ApplyError(409, 'The 8,750 game whitelist allocation is full.')
        }
      }

      let ownCode = ''
      let inserted: { id: string; status: string; referralCode: string; createdAt: Date } | undefined
      for (let attempt = 0; attempt < 3 && !inserted; attempt += 1) {
        ownCode = randomBytes(12).toString('hex')
        try {
          const [created] = await tx.insert(whitelistApplications).values({
            id: randomUUID(),
            email,
            xUsername,
            walletAddress,
            category,
            referralCode: ownCode,
            referredByCode,
            followClicked,
            eligibility,
            ipHash,
            deviceHash,
          }).returning({
            id: whitelistApplications.id,
            status: whitelistApplications.status,
            referralCode: whitelistApplications.referralCode,
            createdAt: whitelistApplications.createdAt,
          })
          inserted = created
        } catch (error) {
          if (getUniqueViolationConstraint(error) !== 'whitelist_applications_referral_code_key') throw error
        }
      }
      if (!inserted) throw new ApplyError(503, 'Could not create a unique referral code. Try again.')

      if (inviter) {
        await tx.insert(whitelistReferrals).values({
          id: randomUUID(),
          inviterApplicationId: inviter.id,
          inviteeApplicationId: inserted.id,
          inviterCode: referredByCode as string,
        })
      }

      return { inserted, referralRecorded: Boolean(inviter) }
    })

    return NextResponse.json({
      application: {
        status: result.inserted.status,
        referralCode: result.inserted.referralCode,
        referralUrl: buildReferralUrl(origin, result.inserted.referralCode),
        category,
        createdAt: result.inserted.createdAt,
      },
      referralRecorded: result.referralRecorded,
    }, { status: 201, headers: noStore })
  } catch (error) {
    if (error instanceof ApplyError) return fail(error.status, error.message, error.field)
    if (error instanceof AgentApiError) return apiErrorResponse(error, 'Could not save this whitelist application.')

    const constraint = getUniqueViolationConstraint(error)
    if (constraint === 'whitelist_applications_referral_code_key') {
      return fail(503, 'Could not create a unique referral code. Try again.')
    }
    return apiErrorResponse(error, 'Could not save this whitelist application.')
  }
}
