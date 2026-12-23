import { NextResponse } from 'next/server'
import {
  RealtimeError,
  accountRealtime,
  adventureRealtime,
  finishRealtime,
  getRealtimeState,
  heartbeatRealtime,
  joinRealtime,
  leaveRealtime,
  packCheckRealtime,
  scoreRealtime,
} from '@/lib/realtime'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

function errorResponse(err: unknown) {
  if (err instanceof RealtimeError) {
    return NextResponse.json({ error: err.message }, { status: err.status, headers: noStore })
  }
  if (err instanceof Error && err.message.includes('DATABASE_URL')) {
    return NextResponse.json(
      { error: 'Realtime is not configured on this deployment.' },
      { status: 503, headers: noStore },
    )
  }
  console.error('realtime route error', err)
  return NextResponse.json({ error: 'Realtime request failed.' }, { status: 500, headers: noStore })
}

// GET /api/realtime?token=... -> current state (also counts as heartbeat;
// clients poll this about once per second).
export async function GET(request: Request) {
  try {
    const token = new URL(request.url).searchParams.get('token')
    const state = await getRealtimeState(token)
    return NextResponse.json(state, { headers: noStore })
  } catch (err) {
    return errorResponse(err)
  }
}

// POST /api/realtime with { action: 'account' | 'adventure' | 'pack-check' | 'join' |
// 'score' | 'finish' | 'heartbeat' | 'leave', ... }. Every action returns
// the same state shape (including server-authoritative balance/escrow).
export async function POST(request: Request) {
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Body must be JSON.' }, { status: 400, headers: noStore })
  }
  try {
    switch (body.action) {
      case 'account': {
        const state = await accountRealtime({ playerToken: body.playerToken, name: body.name })
        return NextResponse.json(state, { headers: noStore })
      }
      case 'adventure': {
        const state = await adventureRealtime({
          token: body.token,
          playerToken: body.playerToken,
          game: body.game,
          level: body.level,
          reward: body.reward,
          name: body.name,
        })
        return NextResponse.json(state, { headers: noStore })
      }
      case 'pack-check':
        return NextResponse.json(await packCheckRealtime({
          token: body.token, playerToken: body.playerToken,
          wallet: body.wallet, tier: body.tier,
        }), { headers: noStore })
      case 'join': {
        const state = await joinRealtime({
          game: body.game,
          mode: body.mode,
          seats: body.seats,
          stake: body.stake,
          name: body.name,
          playerToken: body.playerToken,
        })
        return NextResponse.json(state, { headers: noStore })
      }
      case 'score':
        return NextResponse.json(await scoreRealtime(body.token, body.score, body.seq), { headers: noStore })
      case 'finish':
        return NextResponse.json(await finishRealtime(body.token, body.score, body.seq), { headers: noStore })
      case 'heartbeat':
        return NextResponse.json(await heartbeatRealtime(body.token), { headers: noStore })
      case 'leave':
        return NextResponse.json(await leaveRealtime(body.token), { headers: noStore })
      default:
        return NextResponse.json(
          { error: "action must be one of account|adventure|pack-check|join|score|finish|heartbeat|leave" },
          { status: 400, headers: noStore },
        )
    }
  } catch (err) {
    return errorResponse(err)
  }
}
