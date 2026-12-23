// PartyServer (Cloudflare Durable Objects) entry for the Frogy Pixel gateway.
// Same protocol as server.mjs; state/money stay authoritative in the
// Next.js API + Neon. This only forwards actions and pushes state.
import { routePartykitRequest, Server } from 'partyserver'
const API_BASE = 'https://frog-universe-website.vercel.app'
const PUSH_MS = 500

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

export class FrogyGateway extends Server {
  sessions = new Map() // connection id -> { token, lastPayload, timer }

  onConnect(conn) {
    this.sessions.set(conn.id, { token: null, lastPayload: '', timer: null })
  }

  send(conn, obj) {
    try { conn.send(JSON.stringify(obj)) } catch { /* closed */ }
  }

  pushState(conn, session, state) {
    const { serverNow, ...rest } = state
    const payload = JSON.stringify(rest)
    if (payload !== session.lastPayload) {
      session.lastPayload = payload
      this.send(conn, { type: 'state', state })
    }
  }

  fail(conn, err) {
    this.send(conn, { type: 'error', error: err.message, status: err.status })
  }

  startPush(conn, session) {
    if (session.timer) return
    session.timer = setInterval(async () => {
      if (!session.token) return
      try {
        this.pushState(conn, session, await api(`/api/realtime?token=${encodeURIComponent(session.token)}`))
      } catch (err) {
        this.fail(conn, err)
      }
    }, PUSH_MS)
  }

  async onMessage(conn, raw) {
    const session = this.sessions.get(conn.id) || { token: null, lastPayload: '', timer: null }
    this.sessions.set(conn.id, session)
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return this.fail(conn, new Error('frame must be JSON'))
    }
    try {
      if (msg.type === 'ping') return this.send(conn, { type: 'pong' })
      if (msg.type === 'auth') {
        session.token = msg.token
        this.startPush(conn, session)
        return this.pushState(conn, session, await api(`/api/realtime?token=${encodeURIComponent(session.token)}`))
      }
      if (msg.type === 'join') {
        const state = await api('/api/realtime', {
          method: 'POST',
          body: JSON.stringify({
            action: 'join', game: msg.game, mode: msg.mode, seats: msg.seats,
            stake: msg.stake, name: msg.name, playerToken: msg.playerToken || session.token || undefined,
          }),
        })
        if (state.playerToken) session.token = state.playerToken
        this.startPush(conn, session)
        return this.pushState(conn, session, state)
      }
      if (['score', 'finish', 'leave', 'heartbeat'].includes(msg.type)) {
        if (!session.token) return this.fail(conn, new Error('join or auth first'))
        const state = await api('/api/realtime', {
          method: 'POST',
          body: JSON.stringify({ action: msg.type, token: session.token, score: msg.score, seq: msg.seq }),
        })
        return this.pushState(conn, session, state)
      }
      return this.fail(conn, new Error(`unknown frame type ${msg.type}`))
    } catch (err) {
      this.fail(conn, err)
    }
  }

  onClose(conn) {
    const session = this.sessions.get(conn.id)
    if (session?.timer) clearInterval(session.timer)
    this.sessions.delete(conn.id)
    // Presence loss: API heartbeats stop, match forfeits after 12s window.
  }
}

export default {
  async fetch(request, env) {
    return (await routePartykitRequest(request, env)) || new Response('Not Found', { status: 404 })
  },
}
