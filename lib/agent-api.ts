import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { agentRegistry, scoreBridgeLimits } from '@/lib/db/schema'

export class AgentApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

export async function readJsonBody(request: Request, maxBytes = 4096): Promise<unknown> {
  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > maxBytes) throw new AgentApiError('Request body is too large.', 413)
  if (!request.body) throw new AgentApiError('A JSON body is required.', 400)

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    totalBytes += value.byteLength
    if (totalBytes > maxBytes) {
      await reader.cancel()
      throw new AgentApiError('Request body is too large.', 413)
    }
    chunks.push(value)
  }

  const bytes = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new AgentApiError('Invalid JSON body.', 400)
  }
}

export function requireJsonContentType(request: Request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new AgentApiError('JSON content type required.', 415)
  }
}

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    throw new AgentApiError('Same-origin requests only.', 403)
  }
}

export function getClientIp(request: Request) {
  const trustedProxyIp = request.headers.get('x-real-ip')?.trim()
    ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (trustedProxyIp) return trustedProxyIp
  return process.env.NODE_ENV === 'production' ? null : 'local-development'
}

export function makeRateLimitKey(scope: string, identity: string) {
  const secret = process.env.DATABASE_URL
  if (!secret) return null
  return createHmac('sha256', secret).update(`${scope}:${identity}`).digest('hex')
}

export function getIpRateLimitKey(request: Request, scope: string) {
  const ip = getClientIp(request)
  return ip ? makeRateLimitKey(scope, ip) : null
}

export async function consumeRateLimit(keyHash: string, maxRequests: number, windowMs = 60_000) {
  const now = new Date()
  const windowMinutes = Math.max(1, Math.ceil(windowMs / 60_000))
  const [row] = await db.insert(scoreBridgeLimits).values({
    keyHash,
    windowStartedAt: now,
    requestCount: 1,
  }).onConflictDoUpdate({
    target: scoreBridgeLimits.keyHash,
    set: {
      windowStartedAt: sql`case when ${scoreBridgeLimits.windowStartedAt} <= now() - (${windowMinutes} * interval '1 minute') then now() else ${scoreBridgeLimits.windowStartedAt} end`,
      requestCount: sql`case when ${scoreBridgeLimits.windowStartedAt} <= now() - (${windowMinutes} * interval '1 minute') then 1 else ${scoreBridgeLimits.requestCount} + 1 end`,
    },
  }).returning({
    requestCount: scoreBridgeLimits.requestCount,
    windowStartedAt: scoreBridgeLimits.windowStartedAt,
  })

  return {
    allowed: row.requestCount <= maxRequests,
    retryAfter: Math.max(1, Math.ceil((row.windowStartedAt.getTime() + windowMs - now.getTime()) / 1000)),
  }
}

export function hashAgentApiKey(apiKey: string) {
  return createHash('sha256').update(apiKey).digest('hex')
}

export async function authenticateAgent(request: Request) {
  const match = request.headers.get('authorization')?.match(/^Bearer (fpa_[A-Za-z0-9_-]{43})$/)
  if (!match) throw new AgentApiError('A valid agent API key is required.', 401)

  const apiKeyHash = hashAgentApiKey(match[1])
  const [agent] = await db.select({
    id: agentRegistry.id,
    apiKeyHash: agentRegistry.apiKeyHash,
    status: agentRegistry.status,
  }).from(agentRegistry).where(eq(agentRegistry.apiKeyHash, apiKeyHash)).limit(1)

  const storedHashIsValid = Boolean(agent?.apiKeyHash && /^[a-f0-9]{64}$/.test(agent.apiKeyHash))
  const storedHash = storedHashIsValid ? Buffer.from(agent!.apiKeyHash, 'hex') : Buffer.alloc(32)
  const matches = timingSafeEqual(Buffer.from(apiKeyHash, 'hex'), storedHash)
  if (!agent || !matches) throw new AgentApiError('A valid agent API key is required.', 401)
  if (agent.status !== 'active') throw new AgentApiError('This agent is paused.', 403)

  return { id: agent.id, apiKeyHash }
}

export function normalizeAgentName(value: unknown) {
  if (typeof value !== 'string') return null
  const name = value.trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 32 || !/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(name)) return null
  return { name, normalizedName: name.toLocaleLowerCase('en-US') }
}

export function getUniqueViolationConstraint(error: unknown) {
  let current: unknown = error
  for (let depth = 0; current && depth < 4; depth += 1) {
    if (!(current instanceof Error)) return null
    const candidate = current as Error & { code?: unknown; constraint?: unknown; cause?: unknown }
    if (candidate.code === '23505') return typeof candidate.constraint === 'string' ? candidate.constraint : 'unique'
    current = candidate.cause
  }
  return null
}

export function apiErrorResponse(error: unknown, fallback: string) {
  if (error instanceof AgentApiError) {
    return Response.json({ error: error.message }, { status: error.status, headers: { 'Cache-Control': 'no-store' } })
  }
  return Response.json({ error: fallback }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
}
