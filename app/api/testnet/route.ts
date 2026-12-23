import { NextResponse } from 'next/server'
import { getState, matchSim, questSim, redeemPack, verifyWallet } from '@/lib/testnet'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const noStore = { 'Cache-Control': 'no-store' }

// Staging only. Every action needs a wallet signature proving ownership.
// No admin actions exist here.
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null)
    if (!body || typeof body.wallet !== 'string' || typeof body.signature !== 'string')
      return NextResponse.json({ error: 'wallet and signature required' }, { status: 400, headers: noStore })
    if (!(await verifyWallet(body.wallet, body.signature)))
      return NextResponse.json({ error: 'signature does not match wallet' }, { status: 401, headers: noStore })
    switch (body.action) {
      case 'state': return NextResponse.json(await getState(body.wallet), { headers: noStore })
      case 'quest': return NextResponse.json(await questSim(body.wallet), { headers: noStore })
      case 'match': return NextResponse.json(
        await matchSim(body.wallet, String(body.game || ''), Number(body.stake)), { headers: noStore })
      case 'redeem': return NextResponse.json(
        await redeemPack(body.wallet, Number(body.tier)), { headers: noStore })
      default: return NextResponse.json({ error: 'unknown action' }, { status: 400, headers: noStore })
    }
  } catch {
    return NextResponse.json({ error: 'Testnet staging is unavailable.' }, { status: 503, headers: noStore })
  }
}
