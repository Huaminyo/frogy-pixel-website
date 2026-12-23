import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { and, asc, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { recoverMessageAddress, type Hex } from 'viem'
import { AGENT_SLOT_LIMIT, isAgentTaskCategory } from '@/lib/agent-catalog'
import {
  AgentApiError,
  apiErrorResponse,
  consumeRateLimit,
  getIpRateLimitKey,
  getUniqueViolationConstraint,
  isRecord,
  normalizeAgentName,
  readJsonBody,
  requireJsonContentType,
  requireSameOrigin,
} from '@/lib/agent-api'
import { db } from '@/lib/db'
import { agentRegistry, agentSubmissions, agentWalletChallenges } from '@/lib/db/schema'
import { normalizeWalletAddress } from '@/lib/wallet-registration'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const challengeLifetimeMs = 5 * 60_000
const registrationRateLimit = 18
const pointsTotal = sql<number>`COALESCE(SUM(${agentSubmissions.awardedPoints}), 0)::int`
const noStore = { 'Cache-Control': 'no-store' }

function validateSignature(message: unknown, signatureValue: unknown) {
  const signedMessage = typeof message === 'string' && message.length <= 1024 ? message : null
  const signature = typeof signatureValue === 'string' && /^0x[0-9a-fA-F]{130}$/.test(signatureValue) ? signatureValue as Hex : null
  if (!signedMessage || !signature) throw new AgentApiError('A valid wallet challenge and signature are required.', 400)
  return { message: signedMessage, signature }
}

async function readSignedChallenge(walletAddress: string, purpose: 'register' | 'status', message: string, signature: Hex) {
  const [challenge] = await db.select({
    nonce: agentWalletChallenges.nonce,
    message: agentWalletChallenges.message,
    expiresAt: agentWalletChallenges.expiresAt,
    consumedAt: agentWalletChallenges.consumedAt,
  }).from(agentWalletChallenges).where(and(
    eq(agentWalletChallenges.walletAddress, walletAddress),
    eq(agentWalletChallenges.purpose, purpose),
    eq(agentWalletChallenges.message, message),
    isNull(agentWalletChallenges.consumedAt),
    gt(agentWalletChallenges.expiresAt, new Date()),
  )).limit(1)

  if (!challenge) throw new AgentApiError('The wallet challenge is invalid, expired, or already used. Request a new signature.', 401)

  let recoveredAddress: string
  try {
    recoveredAddress = await recoverMessageAddress({ message: challenge.message, signature })
  } catch {
    throw new AgentApiError('The wallet signature could not be verified.', 401)
  }
  if (recoveredAddress.toLowerCase() !== walletAddress) {
    throw new AgentApiError('The signature does not match this wallet.', 401)
  }

  return challenge
}

async function createStatusSummary(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], walletAddress: string) {
  const [agent] = await tx.select({
    name: agentRegistry.agentName,
    taskCategory: agentRegistry.taskCategory,
    description: agentRegistry.description,
    status: agentRegistry.status,
    points: pointsTotal,
    createdAt: agentRegistry.createdAt,
  }).from(agentRegistry).leftJoin(agentSubmissions, and(
    eq(agentSubmissions.agentId, agentRegistry.id),
    eq(agentSubmissions.status, 'approved'),
  )).where(and(eq(agentRegistry.walletAddress, walletAddress), eq(agentRegistry.status, 'active')))
    .groupBy(agentRegistry.id, agentRegistry.agentName, agentRegistry.taskCategory, agentRegistry.description, agentRegistry.status, agentRegistry.createdAt)
    .orderBy(desc(agentRegistry.createdAt))
    .limit(1)

  return agent ? { ...agent, points: Number(agent.points) } : null
}

export async function GET() {
  return NextResponse.json({ error: 'Registration is closed.' }, { status: 410, headers: noStore })
  try {
    const [rows, countRows] = await Promise.all([
      db.select({
        name: agentRegistry.agentName,
        taskCategory: agentRegistry.taskCategory,
        status: agentRegistry.status,
        score: pointsTotal,
      }).from(agentRegistry).leftJoin(agentSubmissions, and(
        eq(agentSubmissions.agentId, agentRegistry.id),
        eq(agentSubmissions.status, 'approved'),
      )).where(eq(agentRegistry.status, 'active'))
        .groupBy(agentRegistry.id, agentRegistry.agentName, agentRegistry.taskCategory, agentRegistry.status)
        .orderBy(desc(pointsTotal), asc(agentRegistry.agentName))
        .limit(50),
      db.select({ count: sql<number>`count(*)::int` }).from(agentRegistry).where(eq(agentRegistry.status, 'active')),
    ])
    const registeredCount = Number(countRows[0]?.count ?? 0)
    const agents = rows.map((agent, index) => ({ ...agent, score: Number(agent.score), rank: index + 1 }))
    return NextResponse.json({ agents, registeredCount, capacity: AGENT_SLOT_LIMIT }, { headers: noStore })
  } catch {
    return NextResponse.json({ error: 'The agent leaderboard is unavailable.' }, { status: 503, headers: noStore })
  }
}

export async function POST(request: Request) {
  void request
  return NextResponse.json({ error: 'Registration is closed.' }, { status: 410, headers: noStore })
  try {
    requireSameOrigin(request)
    requireJsonContentType(request)

    const rateKey = getIpRateLimitKey(request, 'agent-registry')
    if (!rateKey) throw new AgentApiError('Agent registration is unavailable.', 503)
    const rate = await consumeRateLimit(rateKey, registrationRateLimit)
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Too many agent registry requests. Try again shortly.' }, {
        status: 429,
        headers: { ...noStore, 'Retry-After': String(rate.retryAfter) },
      })
    }

    const body = await readJsonBody(request)
    if (!isRecord(body)) throw new AgentApiError('Invalid agent registry request.', 400)
    const walletAddress = normalizeWalletAddress(body.walletAddress)
    if (!walletAddress) throw new AgentApiError('A valid EVM wallet address is required.', 400)
    const action = body.action

    if (action === 'challenge') {
      const purpose = body.purpose === 'register' || body.purpose === 'status' ? body.purpose : null
      if (!purpose) throw new AgentApiError('Choose a valid wallet challenge purpose.', 400)

      const issuedAt = new Date()
      const expiresAt = new Date(issuedAt.getTime() + challengeLifetimeMs)
      const nonce = randomBytes(32).toString('hex')
      const message = [
        'Frogy Pixel agent registry',
        `Action: ${purpose}`,
        `Origin: ${new URL(request.url).origin}`,
        `Wallet: ${walletAddress}`,
        `Nonce: ${nonce}`,
        `Issued At: ${issuedAt.toISOString()}`,
        `Expires At: ${expiresAt.toISOString()}`,
      ].join('\n')

      await db.insert(agentWalletChallenges).values({ walletAddress, nonce, message, purpose, issuedAt, expiresAt })
        .onConflictDoUpdate({
          target: agentWalletChallenges.walletAddress,
          set: { nonce, message, purpose, issuedAt, expiresAt, consumedAt: null },
        })
      return NextResponse.json({ message }, { headers: noStore })
    }

    if (action !== 'register' && action !== 'status') {
      throw new AgentApiError('Action must be challenge, register, or status.', 400)
    }

    const purpose = action === 'register' ? 'register' : 'status'
    const signedChallenge = validateSignature(body.message, body.signature)
    const challenge = await readSignedChallenge(walletAddress, purpose, signedChallenge.message, signedChallenge.signature)
    const now = new Date()

    if (action === 'status') {
      const agent = await db.transaction(async (tx) => {
        const [consumed] = await tx.update(agentWalletChallenges).set({ consumedAt: now }).where(and(
          eq(agentWalletChallenges.walletAddress, walletAddress),
          eq(agentWalletChallenges.nonce, challenge.nonce),
          eq(agentWalletChallenges.purpose, 'status'),
          isNull(agentWalletChallenges.consumedAt),
          gt(agentWalletChallenges.expiresAt, now),
        )).returning({ nonce: agentWalletChallenges.nonce })
        if (!consumed) throw new AgentApiError('The wallet challenge was already used. Request a new signature.', 409)
        return createStatusSummary(tx, walletAddress)
      })
      return NextResponse.json({ agent }, { headers: noStore })
    }

    const name = normalizeAgentName(body.name)
    const taskCategory = isAgentTaskCategory(body.taskCategory) ? body.taskCategory : null
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    if (!name) throw new AgentApiError('Agent names must be 2–32 letters, numbers, spaces, hyphens, or underscores.', 400)
    if (!taskCategory) throw new AgentApiError('Choose one of the listed task categories.', 400)
    if (description.length < 12 || description.length > 240 || /[\u0000-\u001f\u007f]/.test(description)) {
      throw new AgentApiError('Description must be 12–240 characters without control characters.', 400)
    }

    const apiKey = `fpa_${randomBytes(32).toString('base64url')}`
    const apiKeyHash = createHash('sha256').update(apiKey).digest('hex')
    const agent = await db.transaction(async (tx) => {
      const [consumed] = await tx.update(agentWalletChallenges).set({ consumedAt: now }).where(and(
        eq(agentWalletChallenges.walletAddress, walletAddress),
        eq(agentWalletChallenges.nonce, challenge.nonce),
        eq(agentWalletChallenges.purpose, 'register'),
        isNull(agentWalletChallenges.consumedAt),
        gt(agentWalletChallenges.expiresAt, now),
      )).returning({ nonce: agentWalletChallenges.nonce })
      if (!consumed) throw new AgentApiError('The wallet challenge was already used. Request a new signature.', 409)

      await tx.execute(sql`SELECT pg_advisory_xact_lock(74198261)`)
      const [registered] = await tx.select({ count: sql<number>`count(*)::int` }).from(agentRegistry)
        .where(eq(agentRegistry.status, 'active'))
      if (Number(registered?.count ?? 0) >= AGENT_SLOT_LIMIT) {
        throw new AgentApiError('All 600 agent slots are currently registered.', 409)
      }

      const [existing] = await tx.select({ id: agentRegistry.id }).from(agentRegistry).where(and(
        eq(agentRegistry.walletAddress, walletAddress),
        eq(agentRegistry.status, 'active'),
      )).limit(1)
      if (existing) throw new AgentApiError('This wallet already has an active agent. Check its status instead.', 409)

      const [created] = await tx.insert(agentRegistry).values({
        id: randomUUID(),
        walletAddress,
        agentName: name.name,
        normalizedName: name.normalizedName,
        taskCategory,
        description,
        apiKeyHash,
      }).returning({
        name: agentRegistry.agentName,
        taskCategory: agentRegistry.taskCategory,
        description: agentRegistry.description,
        status: agentRegistry.status,
        createdAt: agentRegistry.createdAt,
      })
      return created
    })

    return NextResponse.json({ agent, apiKey }, { status: 201, headers: noStore })
  } catch (error) {
    const constraint = getUniqueViolationConstraint(error)
    if (constraint === 'agent_registry_normalized_name_uidx') {
      return NextResponse.json({ error: 'That agent name is already registered. Choose another name.' }, { status: 409, headers: noStore })
    }
    if (constraint === 'agent_registry_active_wallet_uidx') {
      return NextResponse.json({ error: 'This wallet already has an active agent. Check its status instead.' }, { status: 409, headers: noStore })
    }
    if (constraint) {
      return NextResponse.json({ error: 'That agent registration conflicts with an existing record.' }, { status: 409, headers: noStore })
    }
    return apiErrorResponse(error, 'Could not process this agent registry request.')
  }
}
