// Two WebSocket clients play a 1v1 through the gateway.
// Usage: start server.mjs, then `node test.mjs` (FROGY_WS_URL overrides).
import WebSocket from 'ws'

const URL = process.env.FROGY_WS_URL || 'ws://localhost:8787'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function client(name) {
  const ws = new WebSocket(URL)
  const c = { ws, name, state: null, errors: [] }
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString())
    if (msg.type === 'state') c.state = msg.state
    if (msg.type === 'error') c.errors.push(msg.error)
  })
  c.send = (obj) => ws.send(JSON.stringify(obj))
  c.open = new Promise((resolve) => ws.on('open', resolve))
  return c
}
async function waitFor(fn, label, timeoutMs = 30_000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    const v = fn()
    if (v) return v
    await sleep(200)
  }
  throw new Error(`timeout: ${label}`)
}

const a = client('WS-A')
const b = client('WS-B')
await Promise.all([a.open, b.open])
a.send({ type: 'join', game: 'aim', mode: '1v1', stake: 1, name: 'WS-A' })
await waitFor(() => a.state?.status === 'queued' || a.state?.status === 'matched', 'A queued')
b.send({ type: 'join', game: 'aim', mode: '1v1', stake: 1, name: 'WS-B' })
await waitFor(() => a.state?.status === 'matched' && b.state?.status === 'matched', 'both matched')
console.log('PASS ws matched, balances', a.state.balance, b.state.balance)
await sleep(3_500)
a.send({ type: 'score', score: 700, seq: 1 })
await waitFor(() => b.state?.opponentScore === 700, 'B sees A score via push')
console.log('PASS ws opponent score pushed')
a.send({ type: 'finish', score: 900, seq: 2 })
b.send({ type: 'finish', score: 100, seq: 1 })
await waitFor(() => a.state?.status === 'champion', 'A champion')
console.log('PASS ws champion balance', a.state.balance)
if (a.state.balance !== 5000.9) throw new Error(`expected 5000.9 got ${a.state.balance}`)
a.ws.close(); b.ws.close()
console.log('ALL PASS')
