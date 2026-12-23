import { randomBytes, randomUUID } from 'node:crypto'
import { eq, or, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import {
  AgentApiError,
  apiErrorResponse,
  consumeRateLimit,
  getIpRateLimitKey,
  getUniqueViolationConstraint,
  isRecord,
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

type ConflictField = 'email' | 'xUsername' | 'walletAddress'

const conflictMessages: Record<ConflictField, string> = {
  email: 'This email is already on the whitelist.',
  xUsername: 'This X username is already on the whitelist.',
  walletAddress: 'This wallet address is already on the whitelist.',
}

function conflictFromRows(rows: { email: string; xUsername: string; walletAddress: string }[], email: string, xUsername: string, walletAddress: string) {
  if (rows.some((row) => row.email === email)) return { field: 'email' as const, message: conflictMessages.email }
  if (rows.some((row) => row.xUsername === xUsername)) return { field: 'xUsername' as const, message: conflictMessages.xUsername }
  if (rows.some((row) => row.walletAddress === walletAddress)) return { field: 'walletAddress' as const, message: conflictMessages.walletAddress }
  return null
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

    const body = await readJsonBody(request, 4096)
    if (!isRecord(body)) throw new ApplyError(400, 'Invalid whitelist application.')

    const email = normalizeEmail(body.email)
    if (!email) throw new ApplyError(400, 'Enter a valid email address.', 'email')

    const xUsername = normalizeXUsername(body.xUsername)
    if (!xUsername) throw new ApplyError(400, 'Enter a valid X username: 1–15 letters, numbers, or underscores.', 'xUsername')

    const walletAddress = normalizeWalletAddress(body.walletAddress)
    if (!walletAddress) {
      throw new ApplyError(400, 'Enter a valid EVM wallet address: 0x followed by 40 hex characters.', 'walletAddress')
    }

    if (!isGameCategory(body.category)) throw new ApplyError(400, 'Choose a game division category.', 'category')
    const category = body.category

    const referralInput = normalizeReferralCodeInput(body.referralCode)
    if (referralInput.state === 'invalid') {
      throw new ApplyError(400, 'This referral code is not valid.', 'referralCode')
    }
    const referredByCode = referralInput.state === 'valid' ? referralInput.code : null
    const followClicked = body.followClicked === true
    const origin = new URL(request.url).origin

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(74201901)`)

      let inviter: { id: string; walletAddress: string; email: string; xUsername: string } | null = null
      if (referredByCode) {
        const [found] = await tx.select({
          id: whitelistApplications.id,
          walletAddress: whitelistApplications.walletAddress,
          email: whitelistApplications.email,
          xUsername: whitelistApplications.xUsername,
        }).from(whitelistApplications).where(eq(whitelistApplications.referralCode, referredByCode)).limit(1)
        if (!found) throw new ApplyError(400, 'This referral code was not found.', 'referralCode')
        if (found.walletAddress === walletAddress || found.email === email || found.xUsername === xUsername) {
          throw new ApplyError(400, 'You cannot use your own referral code.', 'referralCode')
        }
        inviter = found
      }

      const existing = await tx.select({
        email: whitelistApplications.email,
        xUsername: whitelistApplications.xUsername,
        walletAddress: whitelistApplications.walletAddress,
      }).from(whitelistApplications).where(or(
        eq(whitelistApplications.email, email),
        eq(whitelistApplications.xUsername, xUsername),
        eq(whitelistApplications.walletAddress, walletAddress),
      )).limit(3)

      const conflict = conflictFromRows(existing, email, xUsername, walletAddress)
      if (conflict) throw new ApplyError(409, conflict.message, conflict.field)

      const [countRow] = await tx.select({ count: sql<number>`count(*)::int` }).from(whitelistApplications)
      if (Number(countRow?.count ?? 0) >= WHITELIST_ALLOCATIONS.game) {
        throw new ApplyError(409, 'The 8,150 game whitelist allocation is full.')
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
    if (constraint) {
      const field = constraint === 'whitelist_applications_email_key'
        ? 'email'
        : constraint === 'whitelist_applications_x_username_key'
          ? 'xUsername'
          : constraint === 'whitelist_applications_wallet_address_key'
            ? 'walletAddress'
            : null
      if (field) return fail(409, conflictMessages[field], field)
      return fail(409, 'This whitelist application conflicts with an existing record.')
    }
    return apiErrorResponse(error, 'Could not save this whitelist application.')
  }
}
