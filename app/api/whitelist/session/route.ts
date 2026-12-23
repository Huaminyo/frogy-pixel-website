import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { and, eq, gt, isNull, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { recoverMessageAddress, type Hex } from 'viem'
import {
  AgentApiError,
  apiErrorResponse,
  consumeRateLimit,
  getIpRateLimitKey,
  isRecord,
  readJsonBody,
  requireJsonContentType,
  requireSameOrigin,
} from '@/lib/agent-api'
import { db } from '@/lib/db'
import { whitelistApplications, whitelistReferrals, whitelistSessions, whitelistWalletChallenges } from '@/lib/db/schema'
import { buildReferralUrl, getDivisionName } from '@/lib/whitelist'
import { normalizeWalletAddress } from '@/lib/wallet-registration'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const COOKIE_NAME = 'frogy_whitelist_session'
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000
const CHALLENGE_LIFETIME_MS = 5 * 60 * 1000
const rateLimit = 40
const noStore = { 'Cache-Control': 'no-store' }

type ApplicationRow = typeof whitelistApplications.$inferSelect
type SessionExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0]

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function readSessionCookie(request: Request) {
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE_NAME) {
      const value = rest.join('=').trim()
      return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null
    }
  }
  return null
}

function sessionCookie(token: string) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.floor(SESSION_LIFETIME_MS / 1000)}`
}

function clearedSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`
}

async function buildSummary(executor: SessionExecutor, application: ApplicationRow, origin: string) {
  let referralCount = 0
  if (application.eligibility === 'eligible') {
    const [row] = await executor.select({ count: sql<number>`count(*)::int` })
      .from(whitelistReferrals)
      .innerJoin(whitelistApplications, eq(whitelistApplications.id, whitelistReferrals.inviteeApplicationId))
      .where(and(
        eq(whitelistReferrals.inviterApplicationId, application.id),
        eq(whitelistApplications.eligibility, 'eligible'),
      ))
    referralCount = Number(row?.count ?? 0)
  }
  return {
    status: application.status,
    email: application.email,
    xUsername: application.xUsername,
    walletAddress: application.walletAddress,
    category: application.category,
    categoryName: getDivisionName(application.category),
    referralCode: application.referralCode,
    referralUrl: buildReferralUrl(origin, application.referralCode),
    referralCount,
    createdAt: application.createdAt,
  }
}

async function enforceRateLimit(request: Request, scope: string) {
  const key = getIpRateLimitKey(request, scope)
  if (!key) throw new AgentApiError('Whitelist status is unavailable.', 503)
  const limit = await consumeRateLimit(key, rateLimit)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many status requests. Try again shortly.' }, {
      status: 429,
      headers: { ...noStore, 'Retry-After': String(limit.retryAfter) },
    })
  }
  return null
}

export async function GET(request: Request) {
  try {
    const token = readSessionCookie(request)
    if (!token) return NextResponse.json({ authenticated: false }, { headers: noStore })

    const tokenHash = hashToken(token)
    const [row] = await db.select({ application: whitelistApplications })
      .from(whitelistSessions)
      .innerJoin(whitelistApplications, eq(whitelistApplications.walletAddress, whitelistSessions.walletAddress))
      .where(and(
        eq(whitelistSessions.tokenHash, tokenHash),
        isNull(whitelistSessions.revokedAt),
        gt(whitelistSessions.expiresAt, new Date()),
      ))
      .orderBy(sql`CASE WHEN ${whitelistApplications.eligibility} = 'eligible' THEN 0 ELSE 1 END`, whitelistApplications.createdAt)
      .limit(1)

    if (!row) {
      return NextResponse.json({ authenticated: false }, { headers: { ...noStore, 'Set-Cookie': clearedSessionCookie() } })
    }

    const summary = await buildSummary(db, row.application, new URL(request.url).origin)
    return NextResponse.json({ authenticated: true, application: summary }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: 'Whitelist status is unavailable.' }, { status: 503, headers: noStore })
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    requireJsonContentType(request)
    const limited = await enforceRateLimit(request, 'whitelist-session')
    if (limited) return limited

    const body = await readJsonBody(request, 4096)
    if (!isRecord(body)) throw new AgentApiError('Invalid whitelist status request.', 400)

    const walletAddress = normalizeWalletAddress(body.walletAddress)
    if (!walletAddress) throw new AgentApiError('A valid EVM wallet address is required.', 400)
    const origin = new URL(request.url).origin

    if (body.action === 'challenge') {
      const [application] = await db.select({ id: whitelistApplications.id })
        .from(whitelistApplications)
        .where(eq(whitelistApplications.walletAddress, walletAddress))
        .limit(1)
      if (!application) throw new AgentApiError('No whitelist application is registered to this wallet.', 404)

      const issuedAt = new Date()
      const expiresAt = new Date(issuedAt.getTime() + CHALLENGE_LIFETIME_MS)
      const nonce = randomBytes(32).toString('hex')
      const message = [
        'Frogy Pixel whitelist status',
        'Action: session',
        `Origin: ${origin}`,
        `Wallet: ${walletAddress}`,
        `Nonce: ${nonce}`,
        `Issued At: ${issuedAt.toISOString()}`,
        `Expires At: ${expiresAt.toISOString()}`,
      ].join('\n')
      await db.insert(whitelistWalletChallenges).values({
        walletAddress,
        nonce,
        message,
        purpose: 'session',
        issuedAt,
        expiresAt,
      }).onConflictDoUpdate({
        target: whitelistWalletChallenges.walletAddress,
        set: { nonce, message, purpose: 'session', issuedAt, expiresAt, consumedAt: null },
      })
      return NextResponse.json({ message }, { headers: noStore })
    }

    if (body.action !== 'login') throw new AgentApiError('Action must be challenge or login.', 400)

    const message = typeof body.message === 'string' && body.message.length <= 1024 ? body.message : null
    const signature = typeof body.signature === 'string' && /^0x[0-9a-fA-F]{130}$/.test(body.signature) ? body.signature as Hex : null
    if (!message || !signature) throw new AgentApiError('A valid wallet challenge and signature are required.', 400)

    const [challenge] = await db.select({
      nonce: whitelistWalletChallenges.nonce,
      message: whitelistWalletChallenges.message,
      expiresAt: whitelistWalletChallenges.expiresAt,
      consumedAt: whitelistWalletChallenges.consumedAt,
    }).from(whitelistWalletChallenges).where(and(
      eq(whitelistWalletChallenges.walletAddress, walletAddress),
      eq(whitelistWalletChallenges.purpose, 'session'),
      isNull(whitelistWalletChallenges.consumedAt),
      gt(whitelistWalletChallenges.expiresAt, new Date()),
    )).limit(1)
    if (!challenge || challenge.message !== message) {
      throw new AgentApiError('The wallet challenge is invalid, expired, or already used. Sign in again.', 401)
    }

    let recoveredAddress: string
    try {
      recoveredAddress = await recoverMessageAddress({ message: challenge.message, signature })
    } catch {
      throw new AgentApiError('The wallet signature could not be verified.', 401)
    }
    if (recoveredAddress.toLowerCase() !== walletAddress) {
      throw new AgentApiError('The signature does not match this wallet.', 401)
    }

    const previousToken = readSessionCookie(request)
    const previousTokenHash = previousToken ? hashToken(previousToken) : null
    const now = new Date()
    const token = randomBytes(32).toString('base64url')
    const tokenHash = hashToken(token)
    const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS)

    const summary = await db.transaction(async (tx) => {
      const [consumed] = await tx.update(whitelistWalletChallenges).set({ consumedAt: now }).where(and(
        eq(whitelistWalletChallenges.walletAddress, walletAddress),
        eq(whitelistWalletChallenges.nonce, challenge.nonce),
        isNull(whitelistWalletChallenges.consumedAt),
        gt(whitelistWalletChallenges.expiresAt, now),
      )).returning({ nonce: whitelistWalletChallenges.nonce })
      if (!consumed) throw new AgentApiError('The wallet challenge was already used. Sign in again.', 401)

      const [application] = await tx.select().from(whitelistApplications)
        .where(eq(whitelistApplications.walletAddress, walletAddress))
        .orderBy(sql`CASE WHEN ${whitelistApplications.eligibility} = 'eligible' THEN 0 ELSE 1 END`, whitelistApplications.createdAt)
        .limit(1)
      if (!application) throw new AgentApiError('No whitelist application is registered to this wallet.', 404)

      if (previousTokenHash) {
        await tx.update(whitelistSessions).set({ revokedAt: now }).where(and(
          eq(whitelistSessions.tokenHash, previousTokenHash),
          isNull(whitelistSessions.revokedAt),
        ))
      }
      await tx.update(whitelistSessions).set({ revokedAt: now }).where(and(
        eq(whitelistSessions.walletAddress, walletAddress),
        isNull(whitelistSessions.revokedAt),
      ))

      await tx.insert(whitelistSessions).values({ tokenHash, walletAddress, createdAt: now, expiresAt })
      return buildSummary(tx, application, origin)
    })

    return NextResponse.json({ authenticated: true, application: summary }, {
      headers: { ...noStore, 'Set-Cookie': sessionCookie(token) },
    })
  } catch (error) {
    if (error instanceof AgentApiError) {
      if (error.status === 429) return apiErrorResponse(error, 'Too many status requests. Try again shortly.')
      return apiErrorResponse(error, 'Could not process this whitelist status request.')
    }
    return apiErrorResponse(error, 'Could not process this whitelist status request.')
  }
}

export async function DELETE(request: Request) {
  try {
    const origin = request.headers.get('origin')
    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: 'Same-origin requests only.' }, { status: 403, headers: noStore })
    }
    const token = readSessionCookie(request)
    if (token) {
      const tokenHash = Buffer.from(hashToken(token), 'hex')
      const [row] = await db.select({ tokenHash: whitelistSessions.tokenHash })
        .from(whitelistSessions).where(eq(whitelistSessions.tokenHash, hashToken(token))).limit(1)
      if (row) {
        const stored = Buffer.from(row.tokenHash, 'hex')
        if (stored.length === tokenHash.length && timingSafeEqual(stored, tokenHash)) {
          await db.update(whitelistSessions).set({ revokedAt: new Date() })
            .where(and(eq(whitelistSessions.tokenHash, row.tokenHash), isNull(whitelistSessions.revokedAt)))
        }
      }
    }
    return NextResponse.json({ authenticated: false }, { headers: { ...noStore, 'Set-Cookie': clearedSessionCookie() } })
  } catch {
    return NextResponse.json({ error: 'Could not end this whitelist session.' }, { status: 503, headers: noStore })
  }
}
