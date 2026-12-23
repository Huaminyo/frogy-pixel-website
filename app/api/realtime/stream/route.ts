import { getRealtimeState, RealtimeError } from '@/lib/realtime'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Server-Sent Events push channel: one persistent HTTP connection per player.
// The server checks authoritative state in Neon every 500ms and pushes only
// changes, so opponent score / bracket / payout updates arrive without the
// client polling. Each fetch also counts as the player's heartbeat, which is
// what disconnect-forfeit detection relies on. The stream self-closes after
// ~55s (serverless duration cap); EventSource reconnects automatically.
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return new Response('token is required', { status: 400 })

  const encoder = new TextEncoder()
  let closed = false
  const stream = new ReadableStream({
    async start(controller) {
      const send = (chunk: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(chunk))
        } catch {
          closed = true
        }
      }
      send('retry: 1000\n\n')
      let lastPayload = ''
      const startedAt = Date.now()
      let tick = 0
      while (!closed && Date.now() - startedAt < 55_000) {
        if (request.signal.aborted) break
        try {
          const state = await getRealtimeState(token)
          const { serverNow, ...rest } = state
          const payload = JSON.stringify(rest)
          if (payload !== lastPayload) {
            lastPayload = payload
            send(`event: state\ndata: ${JSON.stringify(state)}\n\n`)
          } else if (tick % 20 === 0) {
            send(': heartbeat\n\n')
          }
        } catch (err) {
          if (err instanceof RealtimeError) {
            send(`event: error\ndata: ${JSON.stringify({ error: err.message, status: err.status })}\n\n`)
            break
          }
          send(': retry\n\n')
        }
        tick += 1
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      closed = true
      try {
        controller.close()
      } catch {
        /* already closed by client */
      }
    },
    cancel() {
      closed = true
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
