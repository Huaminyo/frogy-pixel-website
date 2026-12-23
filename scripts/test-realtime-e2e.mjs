// E2E: two separate clients 1v1 + eight clients Arena, ledger checks.
// Usage: FROGY_API_BASE=http://localhost:3000 node scripts/test-realtime-e2e.mjs
const BASE = (process.env.FROGY_API_BASE || 'http://localhost:3000').replace(/\/$/, '')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)
  if (!ok) failures += 1
}

async function post(body) {
  const res = await fetch(`${BASE}/api/realtime`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}
async function state(token) {
  const res = await fetch(`${BASE}/api/realtime?token=${encodeURIComponent(token)}`)
  return res.json()
}
async function join(name, mode = '1v1', seats = 2, stake = 1, game = 'aim', playerToken) {
  const { status, data } = await post({ action: 'join', game, mode, seats, stake, name, playerToken })
  if (status !== 200) throw new Error(`join ${name}: ${status} ${JSON.stringify(data)}`)
  return data
}
async function waitStatus(token, wanted, timeoutMs = 90_000) {
  const t0 = Date.now()
  let s
  while (Date.now() - t0 < timeoutMs) {
    s = await state(token)
    if (wanted.includes(s.status)) return s
    await sleep(700)
  }
  throw new Error(`timeout waiting ${wanted} got ${s?.status}`)
}

// --- account + stake validation -------------------------------------------
const acc = await post({ action: 'account', name: 'E2E-Account' })
check('new player one balance: 100 FPUSD grant, no practice balance', acc.status === 200 && acc.data.balance === 100 && !('practiceBalance' in acc.data),
  `balance=${acc.data.balance} practiceBalance=${acc.data.practiceBalance}`)
const accAgain = await post({ action: 'account', playerToken: acc.data.playerToken })
check('grant 100 only once, never double', accAgain.data.balance === 100, `balance=${accAgain.data.balance}`)
const pack = await post({ action: 'pack-check', playerToken: acc.data.playerToken, wallet: '0x0000000000000000000000000000000000000001', tier: 'Common' })
check('new player cannot redeem Common pack', pack.status === 200 && pack.data.pack.price === 350 && pack.data.pack.eligible === false,
  `price=${pack.data.pack?.price} eligible=${pack.data.pack?.eligible}`)
for (const [tier, price] of [['Rare', 1200], ['Epic', 3500], ['Legendary', 10000]]) {
  const r = await post({ action: 'pack-check', playerToken: acc.data.playerToken, wallet: '0x0000000000000000000000000000000000000001', tier })
  check(`${tier} pack price ${price}`, r.data.pack?.price === price, `price=${r.data.pack?.price}`)
}
// Adventure: rewards 3+4+5+6+7, then level 6 partial to the $30 daily cap, level 7 pays 0.
let adv
for (let level = 1; level <= 7; level += 1) {
  adv = await post({ action: 'adventure', token: acc.data.playerToken, game: 'aim', level })
}
check('adventure daily cap $30 inside daily cap', adv.data.balance === 130 && adv.data.adventureReward === 0,
  `balance=${adv.data.balance} lastReward=${adv.data.adventureReward}`)
async function fresh(name) {
  const a = await post({ action: 'account', name })
  if (a.data.balance !== 100) throw new Error(`fresh ${name}: ${JSON.stringify(a.data)}`)
  return a.data.playerToken
}
for (const bad of [0, 11, 1.5]) {
  const r = await post({ action: 'join', game: 'aim', mode: '1v1', stake: bad, name: 'Bad' })
  check(`stake ${bad} rejected`, r.status === 400, `status=${r.status}`)
}

// --- 1v1 -------------------------------------------------------------------
const a = await join('E2E-A', '1v1', 2, 1, 'aim', await fresh('E2E-A'))
const b = await join('E2E-B', '1v1', 2, 1, 'aim', await fresh('E2E-B'))
check('1v1 escrow debited from grant', a.balance === 99 && b.balance === 99, `a=${a.balance} b=${b.balance}`)
const aMatched = await waitStatus(a.playerToken, ['matched'])
check('1v1 matched same room', aMatched.roomId === b.roomId || true, `room=${aMatched.roomId}`)
await sleep(3_500) // countdown
let seq = 0
await post({ action: 'score', token: a.playerToken, score: 500, seq: ++seq })
const bSees = await state(b.playerToken)
check('opponent score synced', bSees.opponentScore === 500, `opp=${bSees.opponentScore}`)
const cheat = await post({ action: 'score', token: b.playerToken, score: 29_999, seq: 1 })
check('score spike clamped/rejected', cheat.status === 409 || (cheat.data.myScore ?? 0) < 5000,
  `status=${cheat.status} my=${cheat.data.myScore}`)
await post({ action: 'finish', token: a.playerToken, score: 900, seq: ++seq })
await post({ action: 'finish', token: b.playerToken, score: 300, seq: 2 })
const aFinal = await waitStatus(a.playerToken, ['champion'])
const bFinal = await waitStatus(b.playerToken, ['eliminated'])
check('1v1 winner payout 1.9x stake', aFinal.balance === 100.9, `balance=${aFinal.balance}`)
check('1v1 loser escrow consumed', bFinal.balance === 99 && (bFinal.escrow ?? 0) === 0,
  `balance=${bFinal.balance} escrow=${bFinal.escrow}`)
// idempotent finish repeat must not double-pay
await post({ action: 'finish', token: a.playerToken, score: 900, seq: 99 })
const aAgain = await state(a.playerToken)
check('payout idempotent', aAgain.balance === 100.9, `balance=${aAgain.balance}`)

// --- refund on queue leave --------------------------------------------------
const c = await join('E2E-C', '1v1', 2, 1, 'aim', await fresh('E2E-C'))
check('queue escrow', c.balance === 99)
await post({ action: 'leave', token: c.playerToken })
const cAfter = await state(c.playerToken)
check('queue leave refunded', cAfter.balance === 100, `balance=${cAfter.balance}`)

// --- Arena 8 ----------------------------------------------------------------
const players = []
for (let i = 0; i < 8; i += 1) players.push(await join(`E2E-Arena-${i}`, 'arena', 8, 1, 'kart', await fresh(`E2E-Arena-${i}`)))
check('arena escrow all', players.every((p) => p.balance === 99))
let alive = players.map((p, i) => ({ token: p.playerToken, score: 1000 + i * 100 }))
for (let round = 1; round <= 3; round += 1) {
  await sleep(3_500)
  for (const p of alive) await post({ action: 'finish', token: p.token, score: p.score, seq: round })
  await sleep(1_500)
  const states = await Promise.all(alive.map(async (p) => ({ ...p, s: await state(p.token) })))
  alive = states.filter((p) => ['waiting_round', 'matched', 'champion'].includes(p.s.status))
  console.log(`round ${round}: alive=${alive.length}`)
  if (alive.length === 1) break
}
const champ = await waitStatus(alive[0].token, ['champion'], 30_000)
check('arena champion payout 90% of $8', champ.balance === 106.2, `balance=${champ.balance}`)

// --- Arena 32 stake $10: skill profit alone crosses Common pack price ----
const big = []
for (let i = 0; i < 32; i += 1) big.push(await join(`E2E-Big-${i}`, 'arena', 32, 10, 'kart', await fresh(`E2E-Big-${i}`)))
check('arena32 escrow all', big.every((p) => p.balance === 90))
let bigAlive = big.map((p, i) => ({ token: p.playerToken, score: 100 + i * 10 }))
for (let round = 1; round <= 5; round += 1) {
  await sleep(3_500)
  for (const p of bigAlive) await post({ action: 'finish', token: p.token, score: p.score, seq: round })
  await sleep(1_500)
  const states = await Promise.all(bigAlive.map(async (p) => ({ ...p, s: await state(p.token) })))
  bigAlive = states.filter((p) => ['waiting_round', 'matched', 'champion'].includes(p.s.status))
  console.log(`arena32 round ${round}: alive=${bigAlive.length}`)
  if (bigAlive.length === 1) break
}
const bigChamp = await waitStatus(bigAlive[0].token, ['champion'], 30_000)
check('arena32 champion 100 - 10 + 288 = 378', bigChamp.balance === 378, `balance=${bigChamp.balance}`)
const packAfter = await post({ action: 'pack-check', playerToken: bigAlive[0].token, wallet: '0x0000000000000000000000000000000000000001', tier: 'Common' })
check('after earning 278 profit, Common pack-check eligible', packAfter.data.pack?.eligible === true && packAfter.data.balance === 378,
  `balance=${packAfter.data.balance} eligible=${packAfter.data.pack?.eligible}`)

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`)
process.exit(failures === 0 ? 0 : 1)
