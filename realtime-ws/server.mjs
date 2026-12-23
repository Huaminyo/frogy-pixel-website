// Frogy Pixel persistent WebSocket gateway.
//
// Vercel serverless cannot hold WebSocket connections, so this tiny gateway
// runs on any persistent host (Cloudflare/PartyKit-style worker host, Render,
// Fly, a VPS, ...). It owns NO game state and NO money: every action is
// forwarded to the authoritative Next.js API (matchmaking, bracket, FPUSD
// ledger/escrow, anti-cheat all live there in Neon transactions), and the
// gateway pushes authoritative state to each socket whenever it changes.
//
// Protocol (JSON frames):
//   client -> { type:'join', game, mode, seats, stake, name, playerToken? }
//   client -> { type:'auth', token }            (resume an existing player)
//   client -> { type:'score'|'finish', score, seq? }
//   client -> { type:'leave' } / { type:'ping' }
//   server -> { type:'state', state }           (on connect + every change)
//   server -> { type:'error', error, status? } / { type:'pong' }
import { WebSocketServer } from 'ws'

const PORT = Number(process.env.PORT || 8787)
const API_BASE = (process.env.FROGY_API_BASE || 'https://frog-universe-website.vercel.app').replace(/\/$/, '')
const PUSH_MS = 500
const HEARTBEAT_MS = 15_000

async function api(path, init) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `API ${res.status}`)
    err.status = res.status
    throw err
  }
  return data
}

const wss = new WebSocketServer({ port: PORT })
console.log(`frogy realtime ws listening on :${PORT}, api=${API_BASE}`)

wss.on('connection', (socket) => {
  let token = null
  let lastPayload = ''
  let alive = true
  socket.on('pong', () => { alive = true })

  const send = (obj) => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(obj))
  }
  const pushState = (state) => {
    const { serverNow, ...rest } = state
    const payload = JSON.stringify(rest)
    if (payload !== lastPayload) {
      lastPayload = payload
      send({ type: 'state', state })
    }
  }
  const fail = (err) => send({ type: 'error', error: err.message, status: err.status })

  const timer = setInterval(async () => {
    if (!token || socket.readyState !== socket.OPEN) return
    try {
      pushState(await api(`/api/realtime?token=${encodeURIComponent(token)}`))
    } catch (err) {
      fail(err)
    }
  }, PUSH_MS)

  const heartbeat = setInterval(() => {
    if (!alive) return socket.terminate()
    alive = false
    socket.ping()
  }, HEARTBEAT_MS)

  socket.on('message', async (raw) => {
    let msg
    try {
      msg = JSON.parse(raw.toString())
    } catch {
      return fail(new Error('frame must be JSON'))
    }
    try {
      if (msg.type === 'ping') return send({ type: 'pong' })
      if (msg.type === 'auth') {
        token = msg.token
        return pushState(await api(`/api/realtime?token=${encodeURIComponent(token)}`))
      }
      if (msg.type === 'join') {
        const state = await api('/api/realtime', {
          method: 'POST',
          body: JSON.stringify({
            action: 'join', game: msg.game, mode: msg.mode, seats: msg.seats,
            stake: msg.stake, name: msg.name, playerToken: msg.playerToken || token || undefined,
          }),
        })
        if (state.playerToken) token = state.playerToken
        return pushState(state)
      }
      if (['score', 'finish', 'leave', 'heartbeat'].includes(msg.type)) {
        if (!token) return fail(new Error('join or auth first'))
        const state = await api('/api/realtime', {
          method: 'POST',
          body: JSON.stringify({ action: msg.type, token, score: msg.score, seq: msg.seq }),
        })
        return pushState(state)
      }
      return fail(new Error(`unknown frame type ${msg.type}`))
    } catch (err) {
      fail(err)
    }
  })

  socket.on('close', () => {
    clearInterval(timer)
    clearInterval(heartbeat)
    // Presence loss is handled authoritatively: heartbeats stop, and the
    // API forfeits the match after its 12s disconnect window.
  })
})
