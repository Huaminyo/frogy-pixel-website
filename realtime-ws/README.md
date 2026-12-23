# Frogy Pixel realtime WebSocket gateway

Persistent WebSocket front door for 1v1/Arena. State, matchmaking, bracket,
FPUSD ledger/escrow/payout and anti-cheat stay authoritative in the Next.js
API + Neon (`lib/realtime.ts`); this gateway only forwards actions and pushes
state changes to sockets. Vercel serverless cannot hold WebSockets, which is
why this runs separately. The website also ships an SSE push channel
(`/api/realtime/stream`) so realtime works today with zero extra accounts.

## Run locally

```sh
npm install
FROGY_API_BASE=http://localhost:3000 npm start   # ws://localhost:8787
npm test                                          # 2-client 1v1 E2E
```

## Deploy (free tiers, needs the owner's account login)

- **Cloudflare / PartyKit**: `npx partykit deploy` after `npx partykit login`
  (PartyKit runs on Cloudflare; free tier covers this gateway's traffic).
- **Render / Fly.io / Railway**: deploy this folder as a Docker web service,
  set `FROGY_API_BASE=https://frog-universe-website.vercel.app`.
- **Any VPS**: `docker build -t frogy-ws . && docker run -d -p 8787:8787 frogy-ws`
  behind TLS (Caddy/nginx) so browsers can use `wss://`.

After deploy, set `NEXT_PUBLIC_FROGY_WS_URL=wss://<host>` in Vercel env; the
client prefers WebSocket and falls back to SSE, then polling.
