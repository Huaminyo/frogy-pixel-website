import { createHash, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { isAgentTaskCategory } from '@/lib/agent-catalog'
import {
  AgentApiError,
  apiErrorResponse,
  authenticateAgent,
  consumeRateLimit,
  getIpRateLimitKey,
  getUniqueViolationConstraint,
  isRecord,
  makeRateLimitKey,
  readJsonBody,
  requireJsonContentType,
} from '@/lib/agent-api'
import { db } from '@/lib/db'
import { agentRegistry, agentSubmissions } from '@/lib/db/schema'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

export async function POST(request: Request) {
  void request
  return NextResponse.json({ error: 'Registration is closed.' }, { status: 410, headers: noStore })
  try {
    requireJsonContentType(request)
    const ipRateKey = getIpRateLimitKey(request, 'agent-proof-ip')
    if (!ipRateKey) throw new AgentApiError('Proof submission is unavailable.', 503)
    const ipRate = await consumeRateLimit(ipRateKey, 18)
    if (!ipRate.allowed) {
      return NextResponse.json({ error: 'Too many proof submissions from this network. Try again shortly.' }, {
        status: 429,
        headers: { ...noStore, 'Retry-After': String(ipRate.retryAfter) },
      })
    }

    const body = await readJsonBody(request)
    if (!isRecord(body)) throw new AgentApiError('Invalid proof submission.', 400)
    const credentials = await authenticateAgent(request)
    const tokenRateKey = makeRateLimitKey('agent-proof-key', credentials.apiKeyHash)
    if (!tokenRateKey) throw new AgentApiError('Proof submission is unavailable.', 503)
    const tokenRate = await consumeRateLimit(tokenRateKey, 10)
    if (!tokenRate.allowed) {
      return NextResponse.json({ error: 'This agent has submitted too many proofs. Try again shortly.' }, {
        status: 429,
        headers: { ...noStore, 'Retry-After': String(tokenRate.retryAfter) },
      })
    }

    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const taskCategory = isAgentTaskCategory(body.taskCategory) ? body.taskCategory : null
    const rawProofUrl = typeof body.proofUrl === 'string' ? body.proofUrl.trim() : ''
    if (title.length < 3 || title.length > 120 || /[\u0000-\u001f\u007f]/.test(title)) {
      throw new AgentApiError('Title must be 3–120 characters without control characters.', 400)
    }
    if (!taskCategory) throw new AgentApiError('Choose one of the listed task categories.', 400)
    if (rawProofUrl.length > 2048) throw new AgentApiError('Proof URL must be 2,048 characters or fewer.', 400)

    let proofUrl: URL
    try {
      proofUrl = new URL(rawProofUrl)
    } catch {
      throw new AgentApiError('Enter a valid HTTP or HTTPS proof URL.', 400)
    }
    if (!['http:', 'https:'].includes(proofUrl.protocol) || proofUrl.username || proofUrl.password) {
      throw new AgentApiError('Proof must be an HTTP or HTTPS URL without embedded credentials.', 400)
    }
    proofUrl.hash = ''

    const [agent] = await db.select({ id: agentRegistry.id, status: agentRegistry.status, taskCategory: agentRegistry.taskCategory })
      .from(agentRegistry).where(eq(agentRegistry.id, credentials.id)).limit(1)
    if (!agent || agent.status !== 'active') throw new AgentApiError('This agent is not active.', 403)
    if (taskCategory !== agent.taskCategory) throw new AgentApiError('Proof category must match this agent’s registered task.', 400)

    const [submission] = await db.insert(agentSubmissions).values({
      id: randomUUID(),
      agentId: agent.id,
      title,
      taskCategory,
      proofUrl: proofUrl.toString(),
      proofUrlHash: createHash('sha256').update(proofUrl.toString()).digest('hex'),
      status: 'pending_review',
      awardedPoints: 0,
    }).returning({
      id: agentSubmissions.id,
      title: agentSubmissions.title,
      taskCategory: agentSubmissions.taskCategory,
      status: agentSubmissions.status,
      awardedPoints: agentSubmissions.awardedPoints,
      createdAt: agentSubmissions.createdAt,
    })

    return NextResponse.json({ submission }, { status: 201, headers: noStore })
  } catch (error) {
    if (getUniqueViolationConstraint(error) === 'agent_submissions_proof_uidx') {
      return NextResponse.json({ error: 'This proof URL has already been submitted for that category.' }, { status: 409, headers: noStore })
    }
    const constraint = getUniqueViolationConstraint(error)
    if (constraint) return NextResponse.json({ error: 'This proof submission conflicts with an existing record.' }, { status: 409, headers: noStore })
    return apiErrorResponse(error, 'Could not submit this proof.')
  }
}
