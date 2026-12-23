// Frogy Pixel Sepolia staging backend. Test virtual USD only, simulated quest/match.
// Tables are prefixed testnet_ and never touch production whitelist/agent data.
// Real virtual USD prices / claim fee are NOT final and are not published here; the
// numbers below are staging test values only.
import { sql } from 'drizzle-orm'
import { keccak256, encodeAbiParameters, recoverMessageAddress, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { db } from '@/lib/db'

export const TESTNET_CONTRACT = (process.env.NEXT_PUBLIC_TESTNET_CONTRACT ||
  '0x11fb19f6fA8602f9ADAffC3C6E50Bae626Aa6d0d') as Address
export const TEST_GRANT_FP = 30000
// Pack size decision: 1 NFT per pack. Old staging costs below are pending
// recalculation for single-NFT packs and are not final economy numbers.
export const PACK_SIZE = 1
export const REDEEM_PAUSED = true // live Sepolia contract still mints 5; redeploy required
export const TEST_PACK_COSTS = [1000, 2500, 6000, 15000] as const // Common Rare Epic Legendary
export const TIER_NAMES = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'] as const

let ready: Promise<void> | null = null
export function ensureTables() {
  ready ??= (async () => {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS testnet_players (
      wallet text PRIMARY KEY, fp integer NOT NULL DEFAULT 0,
      granted boolean NOT NULL DEFAULT false,
      last_quest_day text, created_at timestamptz NOT NULL DEFAULT now())`)
    await db.execute(sql`CREATE TABLE IF NOT EXISTS testnet_events (
      id bigserial PRIMARY KEY, wallet text NOT NULL, kind text NOT NULL,
      delta_fp integer NOT NULL, detail text, created_at timestamptz NOT NULL DEFAULT now())`)
    await db.execute(sql`CREATE TABLE IF NOT EXISTS testnet_vouchers (
      nonce bigint PRIMARY KEY, wallet text NOT NULL, tier integer NOT NULL,
      fp_cost integer NOT NULL, token_ids integer[] NOT NULL,
      expiry bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`)
  })()
  return ready
}

export const loginMessage = (wallet: string, day: string) =>
  `Frogy Pixel Testnet login\nWallet: ${wallet.toLowerCase()}\nDay: ${day}\nStaging only. No funds move.`

export async function verifyWallet(wallet: string, signature: string): Promise<boolean> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet) || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return false
  const day = new Date().toISOString().slice(0, 10)
  try {
    const recovered = await recoverMessageAddress({
      message: loginMessage(wallet, day), signature: signature as Hex })
    return recovered.toLowerCase() === wallet.toLowerCase()
  } catch { return false }
}

async function logEvent(wallet: string, kind: string, delta: number, detail: string) {
  await db.execute(sql`INSERT INTO testnet_events (wallet, kind, delta_fp, detail)
    VALUES (${wallet}, ${kind}, ${delta}, ${detail})`)
}

export async function getState(walletRaw: string) {
  await ensureTables()
  const wallet = walletRaw.toLowerCase()
  await db.execute(sql`INSERT INTO testnet_players (wallet) VALUES (${wallet})
    ON CONFLICT (wallet) DO NOTHING`)
  // one-time 30,000 test virtual USD grant for staging testers
  const grant = await db.execute(sql`UPDATE testnet_players
    SET fp = fp + ${TEST_GRANT_FP}, granted = true
    WHERE wallet = ${wallet} AND granted = false RETURNING fp`)
  if ((grant as { rows?: unknown[] }).rows?.length) await logEvent(wallet, 'grant', TEST_GRANT_FP, 'staging tester grant')
  const rows = (await db.execute(sql`SELECT fp, granted, last_quest_day
    FROM testnet_players WHERE wallet = ${wallet}`) as { rows: Record<string, unknown>[] }).rows
  const events = (await db.execute(sql`SELECT kind, delta_fp, detail, created_at
    FROM testnet_events WHERE wallet = ${wallet} ORDER BY id DESC LIMIT 20`) as
    { rows: Record<string, unknown>[] }).rows
  return { wallet, fp: Number(rows[0]?.fp ?? 0), contract: TESTNET_CONTRACT,
    packSize: PACK_SIZE, redeemPaused: REDEEM_PAUSED, packCostsTest: TEST_PACK_COSTS, events }
}

export async function questSim(walletRaw: string) {
  await ensureTables()
  const wallet = walletRaw.toLowerCase()
  const day = new Date().toISOString().slice(0, 10)
  const reward = 130 // simulated staging quest reward
  const upd = await db.execute(sql`UPDATE testnet_players
    SET fp = fp + ${reward}, last_quest_day = ${day}
    WHERE wallet = ${wallet} AND (last_quest_day IS NULL OR last_quest_day <> ${day})
    RETURNING fp`)
  if (!(upd as { rows?: unknown[] }).rows?.length)
    return { ok: false, error: 'Simulated quest already claimed today.' }
  await logEvent(wallet, 'quest_sim', reward, 'simulated daily quest')
  return { ok: true, reward, simulated: true }
}

export async function matchSim(walletRaw: string, game: string, stake: number) {
  await ensureTables()
  const wallet = walletRaw.toLowerCase()
  if (!['Trading', 'Aim Trainer', 'Kart Arena'].includes(game)) return { ok: false, error: 'Unknown game.' }
  if (![50, 100, 250].includes(stake)) return { ok: false, error: 'Stake must be 50, 100 or 250 test virtual USD.' }
  const debit = await db.execute(sql`UPDATE testnet_players SET fp = fp - ${stake}
    WHERE wallet = ${wallet} AND fp >= ${stake} RETURNING fp`)
  if (!(debit as { rows?: unknown[] }).rows?.length) return { ok: false, error: 'Not enough test virtual USD.' }
  const win = Math.random() < 0.5
  const payout = win ? Math.floor(stake * 2 * 0.95) : 0 // 5% rake, simulated
  if (payout) await db.execute(sql`UPDATE testnet_players SET fp = fp + ${payout} WHERE wallet = ${wallet}`)
  await logEvent(wallet, 'match_sim', payout - stake, `${game} stake ${stake} ${win ? 'win' : 'loss'} (simulated)`)
  return { ok: true, game, stake, win, payout, simulated: true }
}

type IndexItem = { token: number; tier: string }
let indexCache: IndexItem[] | null = null
async function loadIndex(): Promise<IndexItem[]> {
  if (indexCache) return indexCache
  const res = await fetch('https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/collection-index.json')
  const data = await res.json()
  const items: IndexItem[] = []
  for (const slide of data.slides) for (const row of slide.rows) for (const it of row)
    items.push({ token: it.token, tier: it.tier })
  indexCache = items
  return items
}

export async function redeemPack(walletRaw: string, tier: number) {
  // Do not issue 5-token vouchers after the 1 NFT decision. Redeploy the
  // Sepolia contract (PACK_SIZE 1, single-token voucher) before re-enabling.
  if (REDEEM_PAUSED) return { ok: false, error: 'Pack redeem is paused until the Sepolia contract is redeployed for 1 NFT per pack.' }
  await ensureTables()
  const wallet = walletRaw.toLowerCase()
  if (![0, 1, 2, 3].includes(tier)) return { ok: false, error: 'Tier must be 0-3. Mythic is never sold.' }
  const key = process.env.TESTNET_SIGNER_PRIVATE_KEY
  if (!key) return { ok: false, error: 'Staging signer is not configured on the server.' }
  const cost = TEST_PACK_COSTS[tier]
  const debit = await db.execute(sql`UPDATE testnet_players SET fp = fp - ${cost}
    WHERE wallet = ${wallet} AND fp >= ${cost} RETURNING fp`)
  if (!(debit as { rows?: unknown[] }).rows?.length) return { ok: false, error: 'Not enough test virtual USD.' }
  try {
    const reserved = new Set<number>()
    const vrows = (await db.execute(sql`SELECT token_ids FROM testnet_vouchers`) as
      { rows: { token_ids: number[] }[] }).rows
    for (const r of vrows) for (const id of r.token_ids) reserved.add(Number(id))
    const items = await loadIndex()
    const tierNum = (t: string) => TIER_NAMES.indexOf(t as typeof TIER_NAMES[number])
    const pool = items.filter(i => !reserved.has(i.token))
    const guaranteed = pool.filter(i => tierNum(i.tier) >= tier && tierNum(i.tier) < 4)
    if (!guaranteed.length || pool.length < 5) throw new Error('Staging pool exhausted.')
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]
    const chosen: IndexItem[] = [pick(guaranteed)]
    while (chosen.length < 5) {
      const c = pick(pool)
      if (!chosen.some(x => x.token === c.token)) chosen.push(c)
    }
    const tokenIds = chosen.map(c => c.token)
    const nonce = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000))
    const expiry = BigInt(Math.floor(Date.now() / 1000) + 3600)
    const hash = keccak256(encodeAbiParameters(
      [{ type: 'address' }, { type: 'uint256' }, { type: 'address' }, { type: 'uint8' },
       { type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'uint256[5]' }],
      [TESTNET_CONTRACT, 11155111n, wallet as Address, tier, BigInt(cost), nonce, expiry,
       tokenIds.map(BigInt) as unknown as readonly [bigint, bigint, bigint, bigint, bigint]]))
    const account = privateKeyToAccount(key as Hex)
    const signature = await account.signMessage({ message: { raw: hash } })
    await db.execute(sql`INSERT INTO testnet_vouchers (nonce, wallet, tier, fp_cost, token_ids, expiry)
      VALUES (${nonce.toString()}, ${wallet}, ${tier}, ${cost}, ARRAY[${sql.join(tokenIds.map(id => sql`${id}`), sql`, `)}]::integer[], ${expiry.toString()})`)
    await logEvent(wallet, 'redeem', -cost, `${TIER_NAMES[tier]} pack voucher tokens ${tokenIds.join(',')}`)
    return { ok: true, tier, fpCost: cost, nonce: nonce.toString(), expiry: expiry.toString(),
      tokenIds, rarities: chosen.map(c => c.tier), signature, contract: TESTNET_CONTRACT,
      claimFeeEth: '0.001' }
  } catch (e) {
    await db.execute(sql`UPDATE testnet_players SET fp = fp + ${cost} WHERE wallet = ${wallet}`)
    return { ok: false, error: e instanceof Error ? e.message : 'Redeem failed, test virtual USD refunded.' }
  }
}
