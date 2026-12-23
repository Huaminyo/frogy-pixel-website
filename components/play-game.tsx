'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { adventureLevel, poolFor, AIM_SCORE, ARENA_SEATS, KART_SCORE, type AdventureLevel, type ArenaSeats, type PlayMode } from '@/lib/game-modes'

type GameId = 'trading' | 'aim' | 'kart'
const GAMES: { id: GameId; name: string; rule: string }[] = [
  { id: 'trading', name: 'Trading', rule: 'Trade a $200 match portfolio. Buy and sell coins for 60 seconds. Highest portfolio wins.' },
  { id: 'aim', name: 'Aim Trainer', rule: 'Hit targets, build combos, and clear levels. Misses cost 25 points.' },
  { id: 'kart', name: 'Kart Arena', rule: 'Collect coins, shell rival karts, dodge hazards. Highest score wins.' },
]
const MENU_BACKGROUNDS: Record<GameId, string> = {
  trading: '/game-assets/trading-candles.gif',
  aim: '/game-assets/aim-trainer.gif',
  kart: '/game-assets/kart-arena.gif',
}
const STAKES = [1, 5, 10]
const MIN_STAKE = 1
const MAX_STAKE = 10
type Mode = PlayMode
type OnlineStatus = { playerId?: string; playerToken?: string; name?: string; status: string; queuePosition?: number; roomId?: string | null; seats?: number; room?: { filled: number; seats: number; status: string } | null; myScore?: number; opponentScore?: number; result?: string | null; payout?: number; balance?: number; adventureReward?: number; escrow?: number; match?: { id: string; round: number; opponentName: string | null; startsAt: string; endsAt: string; pool?: { gross: number; fee: number; payout: number } } | null }
const MODES: { id: Mode; name: string; desc: string }[] = [
  { id: 'practice', name: 'Practice', desc: 'No stake · 60s' },
  { id: 'adventure', name: 'Adventure', desc: 'Levels · no timer' },
  { id: '1v1', name: '1v1 Online', desc: 'Human · 60s' },
  { id: 'arena', name: 'Arena', desc: '8/16/32 bracket' },
]
const HOWTO: Record<GameId, string[]> = {
  trading: ['Practice and 1v1 Online run 60 seconds', 'Adventure has no timer: reach the profit target', 'Higher Adventure levels cap leverage harder', 'Arena is an elimination bracket for rank 1'],
  aim: ['Practice and 1v1 Online run 60 seconds', 'Adventure has no timer: reach the score target', 'Higher levels shrink and speed up the target', 'Hits +40 to +80 by combo, misses -25'],
  kart: ['Practice and 1v1 Online run 60 seconds', 'Adventure has no timer: reach the score target', 'Higher levels speed up rivals and hazards', 'Collect coins +100, shell hits +200, crashes -150'],
}
const CONTROLS: Record<GameId, string> = {
  trading: 'Mouse / touch: pick a coin, Buy, Sell',
  aim: 'Mouse / touch: tap the target',
  kart: 'Arrows / WASD / touch to steer, Space to shell, Up or W to boost',
}
let audioCtx: AudioContext | null = null
let soundOn = true
function beep(freq: number, dur = 0.09, type: OscillatorType = 'square', vol = 0.04, delay = 0) {
  if (!soundOn) return
  try {
    audioCtx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    const t = audioCtx.currentTime + delay
    const o = audioCtx.createOscillator(), g = audioCtx.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + dur)
  } catch { /* sound is optional */ }
}
const sfx = {
  click: () => beep(660, 0.06),
  count: () => beep(440, 0.12),
  go: () => { beep(880, 0.18); beep(1320, 0.22, 'square', 0.04, 0.1) },
  hit: (combo: number) => beep(520 + Math.min(combo, 12) * 45, 0.07),
  miss: () => beep(160, 0.14, 'sawtooth', 0.03),
  buy: () => { beep(740, 0.07); beep(990, 0.09, 'square', 0.04, 0.06) },
  sell: () => { beep(990, 0.07); beep(740, 0.09, 'square', 0.04, 0.06) },
  coin: () => { beep(1180, 0.06); beep(1560, 0.1, 'square', 0.04, 0.05) },
  crash: () => beep(110, 0.25, 'sawtooth', 0.06),
  win: () => [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.16, 'square', 0.05, i * 0.11)),
  lose: () => [392, 330, 262].forEach((f, i) => beep(f, 0.18, 'triangle', 0.05, i * 0.13)),
}
const KEYFRAMES = `
@keyframes frogy-pop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
@keyframes frogy-rise{from{transform:translateY(14px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes frogy-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes frogy-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
@keyframes frogy-gain{from{transform:translate(-50%,0);opacity:1}to{transform:translate(-50%,-46px);opacity:0}}
@keyframes frogy-confetti{0%{transform:translateY(-6px) rotate(0);opacity:1}100%{transform:translateY(120px) rotate(540deg);opacity:0}}
@keyframes frogy-pulse-ring{0%{box-shadow:0 0 0 0 rgba(163,230,53,.55)}100%{box-shadow:0 0 0 16px rgba(163,230,53,0)}}
.frogy-pop{animation:frogy-pop .35s ease both}
.frogy-rise{animation:frogy-rise .45s ease both}
.frogy-float{animation:frogy-float 1.6s ease-in-out infinite}
.frogy-shake{animation:frogy-shake .3s ease}
@keyframes frogy-shot{0%{opacity:1;stroke-dashoffset:120}70%{opacity:1}100%{opacity:0;stroke-dashoffset:0}}
@keyframes frogy-impact{0%{transform:translate(-50%,-50%) scale(.3) rotate(0);opacity:1}100%{transform:translate(-50%,-50%) scale(1.9) rotate(45deg);opacity:0}}
@keyframes frogy-target-bob{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(-50%,calc(-50% - 7px))}}
@keyframes frogy-obstacle-slide{0%,100%{transform:translateX(-46px)}50%{transform:translateX(46px)}}
@keyframes frogy-muzzle{0%{transform:translate(-50%,0) scale(1.4);opacity:1}100%{transform:translate(-50%,0) scale(.4);opacity:0}}
@keyframes frogy-lane{from{background-position:0 0}to{background-position:0 44px}}
@keyframes frogy-tracer{from{stroke-dashoffset:120;opacity:1}to{stroke-dashoffset:-120;opacity:0}}
@keyframes frogy-impact{from{transform:translate(-50%,-50%) scale(.35);opacity:1}to{transform:translate(-50%,-50%) scale(2.2);opacity:0}}
@keyframes frogy-target-in{from{transform:translate(-50%,-50%) scale(.35) rotate(-18deg)}to{transform:translate(-50%,-50%) scale(1) rotate(0)}}
.frogy-target-in{animation:frogy-target-in .18s ease-out both}
/* Stage is a fixed 960x540 design scaled to fit the visible viewport. */
.frogy-game-stage{position:absolute;top:50%;left:50%;width:960px;height:540px;transform-origin:center;flex:none}
`
function TimerBar({ left }: { left: number }) {
  return <div className="absolute inset-x-0 top-0 z-40 h-1 overflow-hidden bg-neutral-800/70" aria-hidden>
    <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${left <= 5 ? 'bg-red-500' : 'bg-lime-400'}`} style={{ width: `${Math.max(0, left / 60 * 100)}%` }} />
  </div>
}
const btn = 'rounded-lg bg-lime-400 px-4 py-2.5 font-black text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40'
const fmtMoney = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })
const ghost = 'rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 font-bold text-neutral-100 transition hover:border-lime-400 disabled:opacity-40'

function opponentFor(game: GameId, mode: Mode = '1v1') {
  const hard = false
  if (game === 'trading') return hard ? 201 + Math.random() * 10 : 196 + Math.random() * 10
  if (game === 'aim') return Math.round((AIM_SCORE.practiceOpponentMin + Math.random() * (AIM_SCORE.practiceOpponentMax - AIM_SCORE.practiceOpponentMin)) * (hard ? 1.2 : 1))
  return Math.round((KART_SCORE.practiceOpponentMin + Math.random() * (KART_SCORE.practiceOpponentMax - KART_SCORE.practiceOpponentMin)) * (hard ? 1.2 : 1))
}


function manualFullscreen() {
  // Manual Settings action only. Entering a game never requests fullscreen:
  // Android Chrome shows a system toast for it, and the CSS-rotated
  // 960x540 stage already forces landscape in portrait.
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }
    const fs = document.fullscreenElement ? Promise.resolve() : (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.())
    Promise.resolve(fs).then(() => {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
      return orientation.lock?.('landscape')
    }).catch(() => {})
  } catch { /* CSS forced landscape still applies */ }
}

function OnlineScoreboard({ game, myScore, opponentScore, opponentName, stake, balance, escrow, endsAt }: {
  game: GameId; myScore: number; opponentScore: number; opponentName: string; stake: number; balance: number; escrow?: number; endsAt: string
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  const left = Math.max(0, Math.ceil((new Date(endsAt).getTime() - now) / 1000))
  const diff = myScore - opponentScore
  const fmtScore = (v: number) => game === 'trading' ? `$${v.toFixed(2)}` : Math.round(v).toLocaleString('en-US')
  const fmtDiff = (v: number) => game === 'trading' ? `$${Math.abs(v).toFixed(2)}` : Math.abs(Math.round(v)).toLocaleString('en-US')
  const side = (leading: boolean, trailing: boolean) => `min-w-0 flex-1 px-4 py-2 ${leading ? 'bg-lime-400/20 shadow-[inset_0_0_0_2px_#a3e635]' : trailing ? 'bg-red-500/15 shadow-[inset_0_0_0_2px_rgba(239,68,68,.65)]' : 'bg-black/55'}`
  return (
    <div role="status" aria-label={`You ${fmtScore(myScore)} versus ${opponentName} ${fmtScore(opponentScore)}, ${left} seconds left, stake ${stake} FPUSD`}
      className="pointer-events-none absolute left-1/2 top-2 z-40 flex w-[640px] max-w-[92%] -translate-x-1/2 items-stretch overflow-hidden rounded-2xl border border-white/25 bg-black/80 text-white shadow-[0_10px_35px_rgba(0,0,0,.55)] backdrop-blur-md">
      <div className={side(diff > 0, diff < 0)}>
        <p className="truncate text-[13px] font-black uppercase tracking-[.18em] text-lime-300">You</p>
        <p className="truncate text-[34px] font-black leading-none tabular-nums">{fmtScore(myScore)}</p>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-neutral-300">{game === 'trading' ? 'Match equity · $200 start' : 'Score'}</p>
      </div>
      <div className="flex w-[172px] shrink-0 flex-col items-center justify-center bg-black/70 px-2 py-1.5 text-center">
        <p className={`text-[30px] font-black leading-none tabular-nums ${left <= 10 ? 'text-red-400' : 'text-white'}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
        <p className={`mt-1 text-[13px] font-black uppercase tracking-wide ${diff > 0 ? 'text-lime-300' : diff < 0 ? 'text-red-400' : 'text-neutral-300'}`}>
          {diff === 0 ? 'Tied' : diff > 0 ? `Leading +${fmtDiff(diff)}` : `Behind -${fmtDiff(diff)}`}
        </p>
        <p className="mt-0.5 text-[11px] font-bold text-neutral-300">Stake ${stake} FPUSD</p>
        <p className="text-[10px] font-semibold text-neutral-400">Wallet ${balance.toLocaleString('en-US', { maximumFractionDigits: 2 })}{escrow ? ` · $${escrow} escrow` : ''}</p>
      </div>
      <div className={side(diff < 0, diff > 0) + ' text-right'}>
        <p className="truncate text-[13px] font-black uppercase tracking-[.18em] text-red-300">{opponentName}</p>
        <p className="truncate text-[34px] font-black leading-none tabular-nums">{fmtScore(opponentScore)}</p>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-neutral-300">{game === 'trading' ? 'Match equity · $200 start' : 'Score'}</p>
      </div>
    </div>
  )
}

export function PlayGame({ gameId }: { gameId: GameId }) {
  const game = gameId
  const [stake, setStake] = useState(5)
  const [mode, setMode] = useState<Mode>('1v1')
  const [sound, setSound] = useState(true)
  const [modal, setModal] = useState<'how' | 'settings' | null>(null)
  const [balance, setBalance] = useState(100)
  const [loaded, setLoaded] = useState(false)
  const [matchId, setMatchId] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [result, setResult] = useState('')
  const [count, setCount] = useState(-1) // 3,2,1 then -1 idle; GO flashes over the game
  const [goFlash, setGoFlash] = useState(false)
  const [seats, setSeats] = useState<ArenaSeats>(8)
  const [level, setLevel] = useState(1)
  const [unlocked, setUnlocked] = useState(1)
  const [playerName, setPlayerName] = useState('')
  const [online, setOnline] = useState<OnlineStatus | null>(null)
  const [onlineBusy, setOnlineBusy] = useState(false)
  const [onlineError, setOnlineError] = useState('')
  const [myScore, setMyScore] = useState(0)
  const settledRef = useRef(0)
  const onlineTokenRef = useRef('')
  const onlineMatchRef = useRef('')
  const stakePaidRef = useRef(false)
  const creditedRef = useRef('')
  const seqRef = useRef(0)
  const scoreRef = useRef(0)
  const adventure = adventureLevel(game, level)
  const isOnline = mode === '1v1' || mode === 'arena'
  const effStake = isOnline ? stake : 0
  const arenaPool = poolFor(seats, stake)
  const duelPool = poolFor(2, stake, 0.05)
  const [fit, setFit] = useState({ scale: 0, portrait: false })
  useEffect(() => {
    const update = () => {
      const vv = window.visualViewport
      const vw = vv?.width ?? window.innerWidth
      const vh = vv?.height ?? window.innerHeight
      const portrait = vh > vw
      // Fit the whole 960x540 stage inside the visible area: never crop.
      const scale = portrait ? Math.min(vh / 960, vw / 540) : Math.min(vw / 960, vh / 540)
      setFit({ scale: Math.max(0.1, scale), portrait })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    window.visualViewport?.addEventListener('resize', update)
    return () => { window.removeEventListener('resize', update); window.removeEventListener('orientationchange', update); window.visualViewport?.removeEventListener('resize', update) }
  }, [])

  useEffect(() => {
    const savedUnlocked = Math.max(1, Math.min(50, Number(localStorage.getItem(`frogy-adventure-${game}`)) || 1))
    setUnlocked(savedUnlocked); setLevel(savedUnlocked)
    setPlayerName(localStorage.getItem('frogy-player-name') || `Frog-${Math.floor(1000 + Math.random() * 9000)}`)
    onlineTokenRef.current = localStorage.getItem('frogy-player-token') || ''
    fetch('/api/realtime', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'account', playerToken: onlineTokenRef.current || undefined, name: localStorage.getItem('frogy-player-name') || undefined }) })
      .then(r => r.json()).then(data => {
        if (data.playerToken) { onlineTokenRef.current = data.playerToken; localStorage.setItem('frogy-player-token', data.playerToken) }
        if (typeof data.balance === 'number') setBalance(data.balance)
      }).catch(() => {})
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (count <= 0) return
    sfx.count()
    const t = setTimeout(() => {
      if (count === 1) { setCount(-1); setGoFlash(true); sfx.go(); setPlaying(true); setTimeout(() => setGoFlash(false), 450) }
      else setCount(count - 1)
    }, 650)
    return () => clearTimeout(t)
  }, [count])

  const applyOnline = useCallback((next: OnlineStatus) => {
    if (next.playerToken) { onlineTokenRef.current = next.playerToken; localStorage.setItem('frogy-player-token', next.playerToken) }
    setOnline(next)
    if (next.match && next.match.id !== onlineMatchRef.current && !playing && count < 0) {
      onlineMatchRef.current = next.match.id; seqRef.current = 0
      setResult(''); settledRef.current = -1; scoreRef.current = 0; setMyScore(0)
      setMatchId(m => m + 1); setCount(3)
    }
    const payout = Number(next.payout || next.match?.pool?.payout || poolFor(mode === 'arena' ? seats : 2, stake, mode === 'arena' ? 0.1 : 0.05).payout)
    if (typeof next.balance === 'number') setBalance(next.balance)
    if (!playing && count < 0 && (next.status === 'champion' || next.status === 'eliminated' || next.status === 'waiting_round' || next.result)) {
      const label = next.status === 'champion' ? `${mode === 'arena' ? 'CHAMPION · Rank 1' : 'WIN'} · +$${fmtMoney(payout)} FPUSD`
        : next.status === 'waiting_round' ? 'WIN · Next Arena round soon'
        : next.result === 'win' ? `WIN · +$${fmtMoney(payout)} FPUSD payout`
        : next.result === 'draw' ? 'DRAW · Stake returned to pool rules'
        : 'LOSS · Eliminated'
      setResult(label)
    }
  }, [count, mode, playing])

  const pollOnline = useCallback(async () => {
    const token = onlineTokenRef.current
    if (!token) return
    try {
      const r = await fetch(`/api/realtime?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Online status unavailable')
      applyOnline(data)
    } catch (e) { setOnlineError(e instanceof Error ? e.message : 'Online status unavailable') }
  }, [applyOnline])

  useEffect(() => {
    if (!online || !onlineTokenRef.current) return
    // Persistent push channel: WebSocket gateway when configured, else SSE.
    // Polling stays only as a fallback if the stream errors repeatedly.
    const wsUrl = process.env.NEXT_PUBLIC_FROGY_WS_URL
    let closed = false
    let fallback: ReturnType<typeof setInterval> | null = null
    const startFallback = () => { if (!fallback && !closed) fallback = setInterval(pollOnline, 1000) }
    if (wsUrl) {
      const ws = new WebSocket(wsUrl)
      ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token: onlineTokenRef.current }))
      ws.onmessage = (ev) => { try { const m = JSON.parse(ev.data); if (m.type === 'state') applyOnline(m.state) } catch { /* ignore */ } }
      ws.onerror = startFallback
      ws.onclose = startFallback
      return () => { closed = true; if (fallback) clearInterval(fallback); ws.close() }
    }
    const es = new EventSource(`/api/realtime/stream?token=${encodeURIComponent(onlineTokenRef.current)}`)
    es.addEventListener('state', (ev) => { try { applyOnline(JSON.parse((ev as MessageEvent).data)) } catch { /* ignore */ } })
    es.onerror = startFallback
    return () => { closed = true; if (fallback) clearInterval(fallback); es.close() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(online), pollOnline])

  useEffect(() => {
    if (!playing || !isOnline) return
    const send = () => {
      fetch('/api/realtime', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'score', token: onlineTokenRef.current, score: scoreRef.current, seq: ++seqRef.current }) }).catch(() => {})
    }
    send()
    const t = setInterval(send, 2000)
    return () => clearInterval(t)
  }, [playing, isOnline, matchId])

  const finish = useCallback((score: number, opponent: number, label: string) => {
    if (settledRef.current === matchId) return
    settledRef.current = matchId
    setPlaying(false)
    scoreRef.current = score
    if (isOnline) {
      setResult('Submitting score…')
      fetch('/api/realtime', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'finish', token: onlineTokenRef.current, score, seq: ++seqRef.current }) })
        .then(r => r.json()).then(data => { if (data.status) applyOnline(data); pollOnline() })
        .catch(() => setResult('Score submit failed. Keep this page open.'))
      return
    }
    const win = score > opponent || (mode === 'adventure' && score >= opponent)
    if (win) sfx.win(); else sfx.lose()
    if (mode === 'adventure' && win) {
      const next = Math.min(50, Math.max(unlocked, level + 1))
      setUnlocked(next); localStorage.setItem(`frogy-adventure-${game}`, String(next))
      fetch('/api/realtime', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'adventure', token: onlineTokenRef.current || undefined, game, level }) })
        .then(r => r.json()).then(data => { if (data.playerToken) { onlineTokenRef.current = data.playerToken; localStorage.setItem('frogy-player-token', data.playerToken) } if (typeof data.balance === 'number') setBalance(data.balance); const earned = typeof data.adventureReward === 'number' ? data.adventureReward : 0; setResult(`LEVEL ${level} CLEAR · ${label} · +$${earned} FPUSD · Level ${next} unlocked`) }).catch(() => setResult(`LEVEL ${level} CLEAR · ${label} · Level ${next} unlocked`))
    } else if (mode === 'adventure') {
      setResult(`LEVEL ${level} FAILED · ${label} · Target ${game === 'trading' ? '$' + opponent.toFixed(2) : Math.round(opponent).toLocaleString()}`)
    } else {
      setResult(`${win ? 'WIN' : 'LOSS'} · You ${label} vs simulated rival ${game === 'trading' ? '$' + opponent.toFixed(2) : Math.round(opponent).toLocaleString()} · practice, no stake`)
    }
  }, [adventure.reward, applyOnline, game, isOnline, level, matchId, mode, pollOnline, unlocked])

  async function start() {
    if (playing || count >= 0 || balance < effStake || onlineBusy) return
    sfx.click(); setOnlineError('')
    if (!isOnline) {
      setResult(''); settledRef.current = -1; scoreRef.current = 0; setMyScore(0)
      setMatchId(m => m + 1); setCount(3); return
    }
    setOnlineBusy(true)
    try {
      const cleanName = playerName.trim().slice(0, 24) || 'Frog'
      localStorage.setItem('frogy-player-name', cleanName)
      const r = await fetch('/api/realtime', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'join', game, mode, seats: mode === 'arena' ? seats : 2, stake, name: cleanName, playerToken: onlineTokenRef.current || undefined }) })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Matchmaking unavailable')
      stakePaidRef.current = true
      creditedRef.current = ''; onlineMatchRef.current = ''
      applyOnline(data)
    } catch (e) {
      setOnlineError(e instanceof Error ? e.message : 'Matchmaking unavailable')
    } finally { setOnlineBusy(false) }
  }

  async function cancelOnline() {
    try {
      const r = await fetch('/api/realtime', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'leave', token: onlineTokenRef.current }) })
      const data = await r.json().catch(() => null)
      if (data && typeof data.balance === 'number') setBalance(data.balance)
    } catch { /* local exit still applies */ }
    stakePaidRef.current = false; onlineMatchRef.current = ''; setOnline(null); setResult('')
  }

  const active = GAMES.find(g => g.id === game)!
  const inMenu = matchId === 0 || count > 0
  return (
    <main className="fixed inset-0 overflow-hidden bg-black text-neutral-100">
      <style>{KEYFRAMES}</style>
      <div className="frogy-game-stage flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,#1a2e05_0%,#0a0a0a_55%)]"
        style={{ transform: `translate(-50%,-50%) rotate(${fit.portrait ? 90 : 0}deg) scale(${fit.scale})` }}>
      {(count > 0 || goFlash) && (
        <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center bg-black/45">
          <span key={goFlash ? 'go' : count} className={`frogy-pop text-9xl font-black drop-shadow-[0_0_30px_#a3e635] ${goFlash ? 'text-lime-300' : 'text-white'}`}>{goFlash ? 'GO!' : count}</span>
        </div>
      )}
      {inMenu ? (
        /* Title text sits directly on the themed GIF; only the right control panel is solid. */
        <div className="relative flex min-h-0 flex-1 bg-[#070907]">
          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden p-10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MENU_BACKGROUNDS[game]} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[.78] brightness-110 saturate-125" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,.34)_0%,rgba(0,0,0,.16)_52%,rgba(0,0,0,.06)_100%)]" />
            <a href="/play" aria-label="Back to games" className="relative z-10 grid h-11 w-11 place-items-center rounded-full border border-neutral-800 bg-neutral-900 text-xl font-black text-white transition hover:border-lime-400 hover:text-lime-300">←</a>
            <div className="relative z-10 my-auto max-w-[500px]">
              <p className="text-xs font-black uppercase tracking-[.3em] text-lime-300 [text-shadow:0_1px_8px_rgba(0,0,0,.9),0_0_2px_rgba(0,0,0,.9)]">{mode === 'adventure' ? `Adventure Level ${level} · No timer` : mode === 'arena' ? `${seats} seats · Elimination bracket` : mode === '1v1' ? '1v1 Online · 60 seconds' : 'Practice · 60 seconds'}</p>
              <h1 className="mt-3 text-6xl font-black leading-none tracking-tight text-white [text-shadow:0_2px_14px_rgba(0,0,0,.85),0_0_3px_rgba(0,0,0,.9)]">{active.name}</h1>
              <p className="mt-4 text-lg font-semibold leading-snug text-neutral-100 [text-shadow:0_1px_10px_rgba(0,0,0,.95),0_0_3px_rgba(0,0,0,.95)]">{active.rule}</p>
            </div>
          </div>
          <aside className="relative z-10 flex w-[372px] shrink-0 flex-col overflow-y-auto border-l border-neutral-900 bg-[#0d100d] px-7 py-5 shadow-[-24px_0_50px_rgba(0,0,0,.45)]">
            <div className="flex items-center gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.22em] text-neutral-500">FPUSD</p>
                <p className="mt-1 text-3xl font-black text-white">${balance.toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>
                <p className="mt-0.5 text-xs font-bold text-neutral-400">Stake online or redeem packs</p>
                {online && typeof online.escrow === 'number' && online.escrow > 0 && <p className="mt-0.5 text-xs font-bold text-amber-300">${online.escrow.toLocaleString('en-US', { maximumFractionDigits: 2 })} in escrow</p>}
              </div>
              <div className="ml-auto flex gap-2">
                <button aria-label="How to play" title="How to play" onClick={() => setModal('how')} className="grid h-11 w-11 place-items-center rounded-full border border-neutral-800 bg-neutral-900 text-lg font-black text-neutral-200 transition hover:border-lime-400 hover:text-lime-300">?</button>
                <button aria-label="Settings" title="Settings" onClick={() => setModal('settings')} className="grid h-11 w-11 place-items-center rounded-full border border-neutral-800 bg-neutral-900 text-lg font-black text-neutral-200 transition hover:border-lime-400 hover:text-lime-300">⚙</button>
              </div>
            </div>
            <div className="mt-5">
              <p className="mb-2 text-xs font-bold uppercase tracking-[.22em] text-neutral-500">Mode</p>
              <div className="grid grid-cols-2 rounded-2xl bg-neutral-900 p-1.5">
                {MODES.map(m => (
                  <button key={m.id} onClick={() => { sfx.click(); setMode(m.id) }} aria-pressed={mode === m.id}
                    className={`rounded-xl px-2 py-2.5 text-center transition ${mode === m.id ? 'bg-lime-400 text-black' : 'text-neutral-300 hover:bg-neutral-800'}`} style={mode === m.id ? { backgroundColor: '#a3e635', color: '#000000' } : undefined}>
                    <span className="block text-base font-black">{m.name}</span>
                    <span className={`mt-0.5 block text-[11px] font-bold ${mode === m.id ? 'text-black/65' : 'text-neutral-500'}`} style={mode === m.id ? { color: 'rgba(0,0,0,.68)' } : undefined}>{m.desc}</span>
                  </button>
                ))}
              </div>
            </div>
            {mode === 'adventure' && (
              <div className="mt-4 rounded-2xl border border-lime-400/30 bg-lime-400/10 p-3">
                <div className="flex items-center justify-between">
                  <button className={ghost} disabled={level <= 1} onClick={() => setLevel(l => Math.max(1, l - 1))}>−</button>
                  <strong className="text-lg">Level {level} <span className="text-neutral-400">/ unlocked {unlocked}</span></strong>
                  <button className={ghost} disabled={level >= unlocked} onClick={() => setLevel(l => Math.min(unlocked, l + 1))}>+</button>
                </div>
                <p className="mt-2 font-bold text-lime-200">{adventure.targetLabel}</p>
                <p className="mt-1 text-sm text-neutral-300">{adventure.ruleLabel} · Reward up to ${adventure.reward} FPUSD · daily cap $30</p>
              </div>
            )}
            {isOnline && (
              <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-3">
                <label className="text-xs font-bold uppercase tracking-[.18em] text-neutral-500">Player name
                  <input value={playerName} maxLength={24} onChange={e => setPlayerName(e.target.value)} className="mt-1.5 w-full rounded-lg border border-neutral-700 bg-black px-3 py-2 text-base font-bold normal-case tracking-normal text-white outline-none focus:border-lime-400" />
                </label>
                {mode === 'arena' && <>
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {ARENA_SEATS.map(v => <button key={v} onClick={() => setSeats(v)} aria-pressed={seats === v} className={`rounded-lg py-2 font-black ${seats === v ? 'bg-white text-black' : 'bg-neutral-800 text-neutral-300'}`} style={seats === v ? { backgroundColor: '#ffffff', color: '#000000' } : undefined}>{v} seats</button>)}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-300">Pool ${fmtMoney(arenaPool.gross)} FPUSD · 10% service fee ${fmtMoney(arenaPool.fee)} · Rank 1 wins <strong className="text-lime-300">${fmtMoney(arenaPool.payout)} FPUSD</strong>. Win {Math.log2(seats)} elimination rounds.</p>
                </>}
                {mode === '1v1' && <p className="mt-2 text-sm text-neutral-300">Pool ${fmtMoney(duelPool.gross)} FPUSD · 5% service fee ${fmtMoney(duelPool.fee)} · Winner <strong className="text-lime-300">${fmtMoney(duelPool.payout)} FPUSD</strong> in 60 seconds.</p>}
              </div>
            )}
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-[.22em] text-neutral-500">Stake · FPUSD</p>
              <div className="grid grid-cols-3 rounded-2xl bg-neutral-900 p-1.5">
                {STAKES.map(v => (
                  <button key={v} disabled={!isOnline} onClick={() => setStake(v)} aria-pressed={stake === v && isOnline}
                    className={`rounded-xl px-2 py-2.5 text-lg font-black transition disabled:opacity-35 ${stake === v && isOnline ? 'bg-white text-black' : 'text-neutral-300 hover:bg-neutral-800'}`} style={stake === v && isOnline ? { backgroundColor: '#ffffff', color: '#000000' } : undefined}>${v}</button>
                ))}
              </div>
              <label className="mt-2 flex items-center justify-between gap-3 text-sm font-bold text-neutral-400">Custom entry
                <span className="flex items-center gap-1 rounded-lg border border-neutral-700 bg-black px-2 py-1.5 text-white">$<input aria-label="Custom stake FPUSD" type="number" min={MIN_STAKE} max={MAX_STAKE} step={1} disabled={!isOnline} value={stake}
                  onChange={e => setStake(Math.max(MIN_STAKE, Math.min(MAX_STAKE, Math.floor(Number(e.target.value) || MIN_STAKE))))}
                  className="w-14 bg-transparent text-right font-black outline-none disabled:opacity-40" /> FPUSD</span>
              </label>
              <p className="mt-1 text-xs text-neutral-500">Entry $1–$10 FPUSD per match.</p>
              {isOnline && balance < stake && <p className="mt-3 text-sm font-bold text-amber-300">FPUSD below ${stake}. Clear Adventure or quests to earn more.</p>}
            </div>
            <div className="mt-auto">
              {online && !playing ? (
                <div className="rounded-2xl border border-lime-400/40 bg-lime-400/10 p-4 text-center">
                  <p className="font-black text-lime-200">{online.status === 'queued' ? `Finding human players… ${online.room?.filled ?? 1}/${online.room?.seats ?? online.seats ?? (mode === 'arena' ? seats : 2)}` : online.status === 'waiting_round' ? 'Waiting for next Arena round…' : 'Online room connected'}</p>
                  <p className="mt-1 text-sm text-neutral-300">Keep this page open. Your match starts automatically.</p>
                  <button className={ghost + ' mt-3'} onClick={cancelOnline}>Cancel / Leave</button>
                </div>
              ) : <>
              <button className="w-full rounded-2xl bg-lime-400 py-3.5 text-xl font-black tracking-wide text-black shadow-[0_12px_35px_rgba(163,230,53,.22)] transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={count >= 0 || balance < effStake || onlineBusy} onClick={start} style={{ backgroundColor: '#a3e635', color: '#000000' }}>
                {onlineBusy ? 'CONNECTING…' : balance < effStake ? 'NOT ENOUGH FPUSD' : mode === 'adventure' ? `START LEVEL ${level}` : isOnline ? `FIND MATCH · $${effStake}` : 'START PRACTICE'}
              </button>
              <p className="mt-2 text-center text-sm font-medium text-neutral-500">{mode === 'arena' ? `Rank 1 wins $${fmtMoney(arenaPool.payout)} FPUSD` : mode === '1v1' ? `Winner gets $${fmtMoney(duelPool.payout)} FPUSD` : mode === 'adventure' ? adventure.targetLabel : 'Simulated rival · no stake'}</p>
              {onlineError && <p role="alert" className="mt-2 rounded-lg bg-red-500/15 px-3 py-2 text-center text-sm font-bold text-red-300">{onlineError}</p>}
              </>}
            </div>
          </aside>
          {modal && (
            <div className="absolute inset-0 z-40 grid place-items-center bg-black/70 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={modal === 'how' ? 'How to play' : 'Settings'}>
              <div className="w-[460px] max-w-full rounded-3xl border border-neutral-800 bg-[#111511] p-7 shadow-2xl">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-black text-white">{modal === 'how' ? 'How to play' : 'Settings'}</h2>
                  <button aria-label="Close" onClick={() => setModal(null)} className="grid h-10 w-10 place-items-center rounded-full bg-neutral-900 text-lg font-black text-neutral-200 hover:text-lime-300">×</button>
                </div>
                {modal === 'how' ? (
                  <ul className="mt-5 space-y-3 text-base leading-relaxed text-neutral-300">
                    {HOWTO[game].map(h => <li key={h} className="flex gap-3"><span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-lime-400" /><span>{h}</span></li>)}
                  </ul>
                ) : (
                  <div className="mt-5 space-y-3">
                    <div className="flex items-center justify-between rounded-2xl bg-neutral-900 px-4 py-3">
                      <span className="font-bold">Sound</span>
                      <button className={ghost + ' px-4 py-1.5'} onClick={() => { const v = !sound; setSound(v); soundOn = v; if (v) sfx.click() }}>{sound ? 'ON' : 'OFF'}</button>
                    </div>
                    <div className="flex items-center justify-between rounded-2xl bg-neutral-900 px-4 py-3">
                      <span className="font-bold">Screen</span>
                      <button className={ghost + ' px-4 py-1.5'} onClick={manualFullscreen}>Fullscreen</button>
                    </div>
                    <p className="px-1 pt-1 text-sm leading-relaxed text-neutral-400">{CONTROLS[game]}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* In game: arena fills the whole stage, nothing narrows it. */
        <section className="relative min-h-0 flex-1">
          {game === 'trading' ? <Trading key={matchId} onlineHud={isOnline} mode={mode} adventure={mode === 'adventure' ? adventure : null} onScore={v => { scoreRef.current = v; setMyScore(v) }} onFinish={finish} />
          : game === 'aim' ? <Aim key={matchId} onlineHud={isOnline} mode={mode} adventure={mode === 'adventure' ? adventure : null} onScore={v => { scoreRef.current = v; setMyScore(v) }} onFinish={finish} />
          : <Kart key={matchId} onlineHud={isOnline} mode={mode} adventure={mode === 'adventure' ? adventure : null} onScore={v => { scoreRef.current = v; setMyScore(v) }} onFinish={finish} />}
          {isOnline && online?.match && playing && (
            <OnlineScoreboard game={game} myScore={myScore} opponentScore={Number(online.opponentScore || 0)}
              opponentName={online.match.opponentName || 'Opponent'} stake={stake} balance={balance}
              escrow={online.escrow} endsAt={online.match.endsAt} />
          )}
          {result && !playing && (
            <div className="absolute inset-0 z-30 grid place-items-center bg-black/55 p-6">
              <div role="status" className={`frogy-pop relative w-[560px] max-w-full overflow-hidden rounded-2xl border px-6 py-5 text-center shadow-2xl ${(result.startsWith('WIN') || result.startsWith('LEVEL') && result.includes('CLEAR') || result.startsWith('CHAMPION')) ? 'border-lime-400/60 bg-[#16290a]/95 text-lime-200' : 'border-red-500/40 bg-[#2a0d0d]/95 text-red-200'}`}>
                {(result.startsWith('WIN') || result.includes('CLEAR') || result.startsWith('CHAMPION')) && Array.from({ length: 24 }).map((_, i) => (
                  <span key={i} aria-hidden className="absolute top-0 h-2 w-1.5" style={{ left: `${(i * 41) % 100}%`, background: ['#a3e635', '#facc15', '#38bdf8', '#f472b6'][i % 4], animation: `frogy-confetti ${0.9 + (i % 5) * 0.15}s ease-in ${i * 0.04}s both` }} />
                ))}
                <p className="relative text-xl font-black">{result}</p>
                <div className="relative mt-4 flex justify-center gap-2">
                  <button className={ghost + ' px-5 py-2.5'} onClick={() => { if (isOnline) cancelOnline(); setResult(''); setMatchId(0); stakePaidRef.current = false }}>Menu</button>
                  {!isOnline && <button className={btn + ' px-5 py-2.5'} onClick={() => { if (mode === 'adventure' && result.includes('CLEAR')) setLevel(Math.min(unlocked, level + 1)); start() }}>{mode === 'adventure' && result.includes('CLEAR') ? 'Next Level' : 'Rematch'}</button>}
                  {isOnline && online?.status === 'waiting_round' && <span className="self-center font-bold text-lime-200">Next round starts automatically…</span>}
                </div>
              </div>
            </div>
          )}
        </section>
      )}
      </div>
    </main>
  )
}

type Finish = (score: number, opponent: number, label: string) => void

const COIN_STYLE: Record<string, { color: string; glyph: string }> = {
  BTC: { color: '#f7931a', glyph: '₿' }, ETH: { color: '#627eea', glyph: 'Ξ' },
  SOL: { color: '#14f195', glyph: '◎' }, DOGE: { color: '#c2a633', glyph: 'Ð' },
  PEPE: { color: '#3d8130', glyph: 'P' },
}
function CoinIcon({ sym, size = 34 }: { sym: string; size?: number }) {
  const s = COIN_STYLE[sym]
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden className="shrink-0 drop-shadow-[2px_2px_0_rgba(0,0,0,.6)]">
      <rect x="4" y="1" width="8" height="2" fill={s.color} /><rect x="2" y="3" width="12" height="2" fill={s.color} />
      <rect x="1" y="5" width="14" height="6" fill={s.color} /><rect x="2" y="11" width="12" height="2" fill={s.color} />
      <rect x="4" y="13" width="8" height="2" fill={s.color} />
      <rect x="3" y="4" width="3" height="2" fill="#ffffff" opacity=".55" />
      <text x="8" y="11.5" textAnchor="middle" fontSize="8" fontWeight="900" fill="#0a0a0a" fontFamily="monospace">{s.glyph}</text>
    </svg>
  )
}

function Trading({ onlineHud, mode, adventure, onScore, onFinish }: { onlineHud: boolean; mode: Mode; adventure: AdventureLevel | null; onScore: (score: number) => void; onFinish: Finish }) {
  const [coins, setCoins] = useState([
    { sym: 'BTC', price: 97400, vol: 0.003 }, { sym: 'ETH', price: 1520, vol: 0.0045 },
    { sym: 'SOL', price: 59, vol: 0.007 }, { sym: 'DOGE', price: 0.18, vol: 0.01 },
    { sym: 'PEPE', price: 0.000012, vol: 0.015 },
  ])
  const [sel, setSel] = useState('ETH')
  const [cash, setCash] = useState(200)
  const [leverage, setLeverage] = useState(1)
  const [notice, setNotice] = useState('')
  const [positions, setPositions] = useState<Record<string, { side: 'long' | 'short'; qty: number; entry: number; cost: number; exposure: number }>>({})
  const [left, setLeft] = useState(60)
  const [seeded, setSeeded] = useState(false)
  const done = useRef(false)
  const opponent = useRef(adventure ? adventure.targetScore : opponentFor('trading', mode))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const history = useRef<Record<string, number[]>>({})
  const value = cash + coins.reduce((sum, c) => { const p = positions[c.sym]; return sum + (p ? Math.max(0, p.cost + (p.side === 'long' ? p.qty * (c.price - p.entry) : p.qty * (p.entry - c.price))) : 0) }, 0)
  const totalPnl = value - 200
  const stateRef = useRef({ value }); stateRef.current = { value }
  useEffect(() => { onScore(value); if (adventure && (value >= adventure.targetScore || value <= 200 - adventure.maxDrawdown)) end() }, [value])
  const active = coins.find(c => c.sym === sel)!
  const pos = positions[sel]
  const posPnl = pos ? (pos.side === 'long' ? pos.qty * (active.price - pos.entry) : pos.qty * (pos.entry - active.price)) : 0
  const posValue = pos ? Math.max(0, pos.cost + posPnl) : 0
  const posPct = pos ? posPnl / pos.cost * 100 : 0
  const posLeverage = pos ? pos.exposure / pos.cost : leverage
  const fmt = (v: number) => v < 0.001 ? v.toFixed(8) : v < 1 ? v.toFixed(4) : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const signed = (v: number) => `${v >= 0 ? '+' : '-'}$${Math.abs(v).toFixed(2)}`
  const end = useCallback(() => {
    if (done.current) return; done.current = true
    onFinish(stateRef.current.value, opponent.current, '$' + stateRef.current.value.toFixed(2))
  }, [onFinish])
  useEffect(() => {
    const liquidated = coins.filter(c => {
      const p = positions[c.sym]
      return p && p.cost + (p.side === 'long' ? p.qty * (c.price - p.entry) : p.qty * (p.entry - c.price)) <= 0
    })
    if (!liquidated.length) return
    setPositions(p => {
      const next = { ...p }
      liquidated.forEach(c => delete next[c.sym])
      return next
    })
    const c = liquidated[0], p = positions[c.sym]
    setNotice(`LIQUIDATED · ${c.sym} ${p.side.toUpperCase()} ${Math.round(p.exposure / p.cost)}x`)
    sfx.crash()
  }, [coins, positions])
  useEffect(() => {
    fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,dogecoin,pepe&vs_currencies=usd')
      .then(r => r.json())
      .then((d: Record<string, { usd: number }>) => {
        const live: Record<string, number> = { BTC: d.bitcoin?.usd, ETH: d.ethereum?.usd, SOL: d.solana?.usd, DOGE: d.dogecoin?.usd, PEPE: d.pepe?.usd }
        setCoins(cs => cs.map(c => live[c.sym] > 0 ? { ...c, price: live[c.sym] } : c))
      }).catch(() => {}).finally(() => setSeeded(true))
    const seedTimeout = setTimeout(() => setSeeded(true), 2500)
    const tick = setInterval(() => {
      setCoins(cs => cs.map(c => {
        const next = Math.max(c.price * (1 + (Math.random() - 0.485) * c.vol * 2), c.price * 0.5)
        const h = history.current[c.sym] ?? (history.current[c.sym] = [])
        h.push(next); if (h.length > 120) h.shift()
        return { ...c, price: next }
      }))
    }, 500)
    const clock = adventure ? undefined : setInterval(() => setLeft(l => { if (l <= 1) { clearInterval(clock); end(); return 0 } return l - 1 }), 1000)
    return () => { clearInterval(tick); if (clock) clearInterval(clock); clearTimeout(seedTimeout) }
  }, [end])
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return
    const ctx = canvas.getContext('2d')!; const W = canvas.width, H = canvas.height
    const data = history.current[sel]?.length > 1 ? history.current[sel] : [active.price, active.price]
    const entry = positions[sel]?.entry
    const all = entry ? [...data, entry] : data
    let min = Math.min(...all), max = Math.max(...all)
    const pad = (max - min || max * 0.01) * 0.18; min -= pad; max += pad
    const plotW = W - 92, plotH = H - 34
    const y = (v: number) => 8 + (1 - (v - min) / (max - min)) * (plotH - 16)
    ctx.fillStyle = '#131722'; ctx.fillRect(0, 0, W, H)
    ctx.font = '12px Inter, Arial, sans-serif'; ctx.textAlign = 'left'
    for (let i = 0; i <= 5; i++) {
      const v = min + (max - min) * i / 5, yy = y(v)
      ctx.strokeStyle = '#1e222d'; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(plotW, yy); ctx.stroke()
      ctx.fillStyle = '#787b86'; ctx.fillText(fmt(v), plotW + 8, yy + 4)
    }
    for (let i = 0; i <= 6; i++) {
      const xx = plotW * i / 6
      ctx.strokeStyle = '#1a1e2a'; ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, plotH); ctx.stroke()
      ctx.fillStyle = '#787b86'; ctx.fillText(`${i * 10}s`, Math.min(xx + 3, plotW - 24), H - 10)
    }
    const step = plotW / 120, cw = Math.max(3, step - 1.5)
    data.forEach((v, i) => {
      const prev = i ? data[i - 1] : v, up = v >= prev
      const top = Math.min(y(v), y(prev)), bot = Math.max(y(v), y(prev))
      ctx.fillStyle = up ? '#089981' : '#f23645'
      ctx.fillRect(i * step, top, cw, Math.max(2, bot - top))
      ctx.fillRect(i * step + cw / 2, top - 3, 1, Math.max(2, bot - top) + 6)
    })
    if (entry) {
      const yy = y(entry)
      ctx.strokeStyle = '#2962ff'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4])
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(plotW, yy); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = positions[sel]?.side === 'short' ? '#f23645' : '#089981'; ctx.fillRect(8, yy - 22, 218, 19)
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Inter, Arial, sans-serif'
      ctx.fillText(`${positions[sel]?.side === 'short' ? 'SHORT' : 'LONG'} ${Math.round((positions[sel]?.exposure || 0) / (positions[sel]?.cost || 1))}x ENTRY ${fmt(entry)}`, 14, yy - 8)
    }
    const ly = y(active.price)
    ctx.strokeStyle = 'rgba(209,212,220,.45)'; ctx.setLineDash([3, 4])
    ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(plotW, ly); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = data.length > 1 && active.price >= data[data.length - 2] ? '#089981' : '#f23645'
    ctx.fillRect(plotW + 2, ly - 11, 88, 22)
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Inter, Arial, sans-serif'; ctx.fillText(fmt(active.price), plotW + 8, ly + 4)
  }, [coins, sel, active.price, positions])
  function open(side: 'long' | 'short') {
    if (done.current || cash < 50 || (pos && pos.side !== side)) return
    if (side === 'long') sfx.buy(); else sfx.sell()
    setNotice('')
    setCash(c => c - 50)
    setPositions(p => {
      const old = p[sel], exposure = 50 * leverage, qty = exposure / active.price
      const totalQty = (old?.qty || 0) + qty, cost = (old?.cost || 0) + 50
      const totalExposure = (old?.exposure || 0) + exposure
      return { ...p, [sel]: { side, qty: totalQty, cost, exposure: totalExposure, entry: totalExposure / totalQty } }
    })
  }
  function close() {
    if (done.current || !pos) return
    sfx.sell(); setCash(c => c + posValue)
    setPositions(p => { const next = { ...p }; delete next[sel]; return next })
  }
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#131722] text-[#d1d4dc]">
      <div className="flex h-11 shrink-0 items-center gap-4 border-b border-[#2a2e39] bg-[#1e222d] px-3 text-[13px]">
        {!onlineHud && <span className={!adventure && left <= 10 ? 'font-bold text-[#f23645]' : 'font-bold text-white'}>{adventure ? `Level ${adventure.level} · Target $${adventure.targetScore.toFixed(0)}` : mm}</span>}
        {!onlineHud && <><span className="ml-auto text-[13px] font-bold uppercase tracking-wide text-[#787b86]">Equity</span>
        <span className="text-[15px] font-black text-white">${value.toFixed(2)}</span>
        <span className="text-[13px] font-bold uppercase tracking-wide text-[#787b86]">PnL</span>
        <span className={`text-[15px] font-black ${totalPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>{signed(totalPnl)}</span></>}
      </div>
      <div className="h-1 shrink-0 bg-[#2a2e39]"><div className={`h-full transition-[width] duration-1000 ease-linear ${left <= 10 ? 'bg-[#f23645]' : 'bg-[#2962ff]'}`} style={{ width: `${adventure ? Math.max(0, Math.min(100, totalPnl / adventure.profitTarget * 100)) : left / 60 * 100}%` }} /></div>
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <canvas ref={canvasRef} width={760} height={360} className="block h-full w-full" aria-label={`${sel} price chart`} />
          {!seeded && <span className="absolute inset-0 grid place-items-center bg-[#131722]/80 text-sm font-semibold">Loading prices…</span>}
        </div>
        <aside className="flex w-[238px] shrink-0 flex-col border-l border-[#2a2e39] bg-[#1e222d] p-3 text-[13px]">
          <div className="flex justify-between text-xs font-semibold uppercase tracking-wide text-[#787b86]"><span>Equity</span><span className="text-white">${value.toFixed(2)}</span></div>
          <div className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#787b86]">Position</div>
          {pos ? <dl className="mt-2 space-y-2">
            <div className="flex justify-between"><dt className="text-[#787b86]">Side</dt><dd className={`font-bold ${pos.side === 'long' ? 'text-[#089981]' : 'text-[#f23645]'}`}>{pos.side.toUpperCase()} ${pos.cost.toFixed(0)} · {Math.round(posLeverage)}x</dd></div>
            <div className="flex justify-between"><dt className="text-[#787b86]">Exposure · FPUSD</dt><dd className="font-semibold text-white">${pos.exposure.toLocaleString('en-US')}</dd></div>
            <div className="flex justify-between"><dt className="text-[#787b86]">Entry</dt><dd className="font-semibold text-white">${fmt(pos.entry)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#787b86]">Current</dt><dd className="font-semibold text-white">${fmt(active.price)}</dd></div>
            <div className="flex justify-between border-t border-[#2a2e39] pt-2"><dt className="text-[#787b86]">PnL · FPUSD</dt><dd className={`font-bold ${posPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>{signed(posPnl)} ({posPct >= 0 ? '+' : ''}{posPct.toFixed(2)}%)</dd></div>
          </dl> : null}
          {notice && <p role="status" className="mt-3 rounded bg-[#f23645]/15 px-2 py-2 text-center text-xs font-black text-[#f23645]">{notice}</p>}
          <div className="mt-auto space-y-2">
            <div>
              <div className="mb-1.5 flex justify-between text-xs font-semibold uppercase tracking-wide text-[#787b86]"><span>Leverage</span><span className="text-white">{leverage}x · ${(50 * leverage).toLocaleString('en-US')} FPUSD exposure</span></div>
              <div className="grid grid-cols-5 gap-1">
                {[1, 10, 50, 100, 500].filter(v => !adventure || v <= adventure.maxLeverage).map(v => (
                  <button key={v} aria-pressed={leverage === v} onClick={() => { sfx.click(); setLeverage(v) }}
                    className={`rounded py-2 text-xs font-black ${leverage === v ? 'bg-white text-black' : 'bg-[#2a2e39] text-[#b2b5be] hover:text-white'}`}
                    style={leverage === v ? { backgroundColor: '#ffffff', color: '#000000' } : undefined}>{v}x</button>
                ))}
              </div>
            </div>
            <button className="w-full rounded bg-[#089981] py-3 font-bold text-white hover:bg-[#067a6b] disabled:opacity-40" disabled={!seeded || cash < 50 || (!adventure && left === 0) || (!!pos && pos.side === 'short')} onClick={() => open('long')}>LONG / BUY $50 · {leverage}x {sel}</button>
            <button className="w-full rounded bg-[#f23645] py-3 font-bold text-white hover:bg-[#d92c3a] disabled:opacity-40" disabled={!seeded || cash < 50 || (!adventure && left === 0) || (!!pos && pos.side === 'long')} onClick={() => open('short')}>SHORT / SELL $50 · {leverage}x {sel}</button>
            <button className="w-full rounded border border-[#434651] bg-[#2a2e39] py-2.5 font-bold text-white hover:border-white disabled:opacity-40" disabled={!pos || (!adventure && left === 0)} onClick={close}>Close {pos ? `${pos.side.toUpperCase()} · $${posValue.toFixed(2)}` : 'position'}</button>
            {pos && <p className="text-center text-xs text-[#787b86]">Close first to switch direction.</p>}
          </div>
        </aside>
      </div>
      <div className="grid h-[58px] shrink-0 grid-cols-5 border-t border-[#2a2e39] bg-[#1e222d]">
        {coins.map(c => (
          <button key={c.sym} onClick={() => { sfx.click(); setSel(c.sym) }} aria-pressed={sel === c.sym}
            className={`flex items-center justify-center gap-1.5 border-r border-[#2a2e39] px-1 ${sel === c.sym ? 'bg-[#2a2e39] shadow-[inset_0_2px_0_#2962ff]' : 'hover:bg-[#252a36]'}`}>
            <span className="text-[13px] font-bold text-white">{c.sym}</span>
            <span className="text-[13px] text-[#b2b5be]">${fmt(c.price)}</span>
            {positions[c.sym] && <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${positions[c.sym].side === 'long' ? 'bg-[#089981]' : 'bg-[#f23645]'}`} />}
          </button>))}
      </div>
    </div>
  )
}

const ASSET = (n: string) => `/game-assets/${n}.png`
function loadSprites(names: string[]) {
  const imgs: Record<string, HTMLImageElement> = {}
  for (const n of names) { const im = new Image(); im.src = ASSET(n); imgs[n] = im }
  return imgs
}
function drawSprite(ctx: CanvasRenderingContext2D, im: HTMLImageElement | undefined, x: number, y: number, w: number, h: number, rot = 0, alpha = 1) {
  if (!im || !im.complete || !im.naturalWidth) return
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); if (rot) ctx.rotate(rot)
  ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore()
}

function Aim({ onlineHud, mode, adventure, onScore, onFinish }: { onlineHud: boolean; mode: Mode; adventure: AdventureLevel | null; onScore: (score: number) => void; onFinish: Finish }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hud, setHud] = useState({ left: 60, score: 0, misses: 0 })
  const done = useRef(false)
  const opponent = useRef(adventure ? adventure.targetScore : opponentFor('aim', mode))
  const state = useRef({ score: 0, misses: 0, combo: 0, lastShotAt: -Infinity, tx: 480, ty: 210, size: adventure ? adventure.targetSize : 118, px: 480, py: 240, shotAt: -9, sx: 0, sy: 0, hit: false, popup: '', popupAt: -9, shake: 0 })
  const end = useCallback(() => {
    if (done.current) return; done.current = true
    setHud({ left: 0, score: state.current.score, misses: state.current.misses })
    onFinish(state.current.score, opponent.current, state.current.score.toLocaleString())
  }, [onFinish])

  useEffect(() => {
    const canvas = canvasRef.current!, ctx = canvas.getContext('2d')!
    const img = loadSprites(['bg_wood', 'curtain', 'grass_stall', 'crate', 'barrier', 'target', 'target_red', 'stick', 'crosshair', 'burst', 'flame', 'gun1', 'gun2', 'gun3', 'gun4', 'gun5'])
    let raf = 0; const t0 = performance.now(); (state.current as unknown as { epoch: number }).epoch = t0
    const frame = (now: number) => {
      const t = (now - t0) / 1000, s = state.current
      const left = adventure ? 0 : Math.max(0, Math.ceil(60 - t))
      setHud(h => (h.left === left && h.score === s.score && h.misses === s.misses ? h : { left, score: s.score, misses: s.misses }))
      if (!adventure && t >= 60 && !done.current) end()
      ctx.save()
      if (t - s.shake < 0.18) ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8)
      // shooting-range backdrop: Kenney wood wall tiles + curtain + grass
      for (let x = 0; x < 960; x += 256) for (let y = 0; y < 430; y += 256) ctx.drawImage(img.bg_wood, x, y, 256, 256)
      ctx.fillStyle = 'rgba(8,18,6,.55)'; ctx.fillRect(0, 0, 960, 540)
      for (let x = 0; x < 960; x += 256) ctx.drawImage(img.curtain, x, 0, 256, 80)
      for (let x = 0; x < 960; x += 132) ctx.drawImage(img.grass_stall, x, 400, 132, 200)
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 428, 960, 112)
      // distance boards
      ctx.font = '900 22px Arial'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(236,252,203,.75)'
      ctx.fillText('10M', 180, 112); ctx.fillText('25M', 480, 112); ctx.fillText('50M', 780, 112)
      // obstacles: crate sprites + sliding race barrier sprite
      drawSprite(ctx, img.crate, 92, 392, 150, 150); drawSprite(ctx, img.crate, 92, 262, 118, 118)
      drawSprite(ctx, img.crate, 868, 392, 150, 150); drawSprite(ctx, img.crate, 868, 262, 118, 118)
      const bx = 480 + Math.sin(t * 1.5) * 190
      drawSprite(ctx, img.crate, bx - 62, 418, 124, 124); drawSprite(ctx, img.crate, bx + 62, 418, 124, 124)
      s.tx += Math.sin(t * 2.1 * (adventure?.targetSpeed || 1)) * 0.7 * (adventure?.targetSpeed || 1)
      // target on a wooden stick sprite
      drawSprite(ctx, img.stick, s.tx, s.ty + s.size / 2 + 42, 30, 112)
      drawSprite(ctx, s.combo >= 8 ? img.target_red : img.target, s.tx, s.ty + Math.sin(t * 3) * 6, s.size, s.size)
      // tracer + impact burst sprite
      const sinceShot = t - s.shotAt
      if (sinceShot < 0.22) {
        ctx.strokeStyle = s.hit ? '#fde047' : '#fca5a5'; ctx.lineWidth = 4; ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(575, 235); ctx.lineTo(s.sx, s.sy); ctx.stroke()
        drawSprite(ctx, img.burst, s.sx, s.sy, 92 + sinceShot * 160, 94 + sinceShot * 160, sinceShot * 4, 1 - sinceShot * 3.5)
        drawSprite(ctx, img.flame, 575, 232, 128, 122, 0, 1 - sinceShot * 3)
      }
      // first-person hands + shotgun sprite, recoil frames after a shot
      const recoil = sinceShot < 0.09 ? 2 : sinceShot < 0.18 ? 3 : sinceShot < 0.3 ? 4 : sinceShot < 0.42 ? 5 : 1
      const bobY = Math.sin(t * 2.2) * 5, swayX = (s.px - 480) * 0.035
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img[`gun${recoil}`], swayX, bobY + (recoil > 1 ? 18 : 0), 960, 540)
      ctx.imageSmoothingEnabled = true
      // crosshair sprite follows pointer
      drawSprite(ctx, img.crosshair, s.px, s.py, 64, 64)
      if (t - s.popupAt < 0.75 && s.popup) {
        ctx.font = '900 34px Arial'; ctx.fillStyle = s.popup.startsWith('+') ? '#a3e635' : '#f87171'
        ctx.strokeStyle = '#000'; ctx.lineWidth = 5
        const py = s.sy - 44 - (t - s.popupAt) * 55
        ctx.strokeText(s.popup, s.sx, py); ctx.fillText(s.popup, s.sx, py)
      }
      ctx.restore()
      if (!done.current) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [end])

  function coords(e: React.PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect()
    if (window.innerHeight > window.innerWidth) {
      return { x: Math.min(960, Math.max(0, (e.clientY - r.top) / r.height * 960)), y: Math.min(540, Math.max(0, (r.right - e.clientX) / r.width * 540)) }
    }
    return { x: Math.min(960, Math.max(0, (e.clientX - r.left) / r.width * 960)), y: Math.min(540, Math.max(0, (e.clientY - r.top) / r.height * 540)) }
  }
  function shoot(e: React.PointerEvent) {
    if (done.current) return
    const s = state.current
    const shotNow = performance.now()
    if (shotNow - s.lastShotAt < AIM_SCORE.shotCooldownMs) return
    s.lastShotAt = shotNow
    const c = coords(e)
    s.px = c.x; s.py = c.y; s.sx = c.x; s.sy = c.y
    s.shotAt = performance.now() / 1000 - 0 // relative set below via popup timing fallback
    // shot timing uses rAF clock offset stored on first shot
    const now = performance.now()
    if (!(s as unknown as { epoch?: number }).epoch) (s as unknown as { epoch: number }).epoch = now
    s.shotAt = (now - ((s as unknown as { epoch: number }).epoch)) / 1000
    s.popupAt = s.shotAt
    const bx = 480 + Math.sin(s.shotAt * 1.5) * 190
    const blocked = (c.x < 167 && c.y > 200) || (c.x > 793 && c.y > 200) || (Math.abs(c.x - bx) < 126 && Math.abs(c.y - 418) < 40)
    const dist = Math.hypot(c.x - s.tx, c.y - s.ty)
    if (!blocked && dist <= s.size / 2) {
      s.hit = true; s.combo++
      const gain = AIM_SCORE.hitBase + Math.min(s.combo - 1, AIM_SCORE.comboCap) * AIM_SCORE.comboStep
      s.score += gain; s.popup = `+${gain}`; sfx.hit(s.combo)
      s.tx = 230 + Math.random() * 500; s.ty = 140 + Math.random() * 190
      s.size = Math.max(adventure ? Math.max(42, adventure.targetSize - 24) : 72, (adventure?.targetSize || 122) - s.combo * 3)
    } else {
      s.hit = false; s.misses++; s.combo = 0; s.score = Math.max(0, s.score - AIM_SCORE.missPenalty)
      s.popup = blocked ? `BLOCKED -${AIM_SCORE.missPenalty}` : `-${AIM_SCORE.missPenalty}`; s.shake = s.shotAt; sfx.miss()
    }
    setHud({ left: hud.left, score: s.score, misses: s.misses }); onScore(s.score); if (adventure && (s.score >= adventure.targetScore || s.misses >= adventure.missLimit)) end()
  }
  return <div className="relative h-full">
    {!adventure && <TimerBar left={hud.left} />}
    {!onlineHud && <div className="pointer-events-none absolute left-3 top-3 z-40 flex gap-2 font-black">
      <span className={`rounded-lg bg-black/70 px-3 py-1.5 ${!adventure && hud.left <= 5 ? 'text-red-400' : ''}`}>{adventure ? `Level ${adventure.level} · Target ${adventure.targetScore.toLocaleString()} · Miss ${hud.misses}/${adventure.missLimit}` : `${hud.left}s`}</span>
      <span className="rounded-lg bg-black/70 px-3 py-1.5">{hud.score.toLocaleString()}</span>
    </div>}
    <canvas ref={canvasRef} width={960} height={540} className="block h-full w-full cursor-none touch-none select-none bg-black"
      onPointerMove={e => { const c = coords(e); state.current.px = c.x; state.current.py = c.y }}
      onPointerDown={shoot} aria-label="Aim Trainer first person shooting range" />
  </div>
}

function Kart({ onlineHud, mode, adventure, onScore, onFinish }: { onlineHud: boolean; mode: Mode; adventure: AdventureLevel | null; onScore: (score: number) => void; onFinish: Finish }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const keys = useRef<Record<string, boolean>>({})
  const [hud, setHud] = useState({ left: 60, score: 0, coins: 0, hits: 0, crashes: 0, shellReady: true })
  const done = useRef(false)
  const opponent = useRef(adventure ? adventure.targetScore : opponentFor('kart', mode))
  const finalScore = useRef(0)
  const end = useCallback(() => {
    if (done.current) return; done.current = true
    setHud(h => ({ ...h, left: 0, score: Math.round(finalScore.current) }))
    onFinish(finalScore.current, opponent.current, Math.round(finalScore.current).toLocaleString())
  }, [onFinish])

  useEffect(() => {
    const canvas = canvasRef.current!, ctx = canvas.getContext('2d')!
    const img = loadSprites(['track_grass', 'track_asphalt', 'track_curb', 'kart_tree', 'kart_tires', 'kart_green', 'kart_red', 'kart_blue', 'kart_yellow', 'kart_coin', 'kart_barrier', 'kart_cone', 'kart_oil', 'kart_shell', 'flame', 'smoke', 'burst'])
    let raf = 0, last = performance.now(), elapsed = 0, roadY = 0, distance = 0, coinsGot = 0, shellHits = 0, crashes = 0, invuln = 0, spawn = 0
    type Popup = { x: number; y: number; text: string; color: string; life: number }
    let popups: Popup[] = []
    const kart = { x: 480, y: 420, vx: 0 }
    type Item = { x: number; y: number; kind: 'coin' | 'barrier' | 'cone' | 'oil' }
    let items: Item[] = []
    type Puff = { x: number; y: number; life: number; big: boolean }
    let puffs: Puff[] = []
    type Rival = { x: number; y: number; vx: number; pace: number; car: string; racer: string; phase: number }
    const rivals: Rival[] = [
      { x: 350, y: 90, vx: 0, pace: adventure ? adventure.rivalPace : 0.72, car: 'kart_blue', racer: '', phase: 0 },
      { x: 610, y: 30, vx: 0, pace: adventure ? Math.min(1.12, adventure.rivalPace + 0.08) : 0.82, car: 'kart_red', racer: '', phase: 2 },
      { x: 480, y: -110, vx: 0, pace: adventure ? Math.max(0.6, adventure.rivalPace - 0.06) : 0.66, car: 'kart_yellow', racer: '', phase: 4 },
    ]
    let shell = { x: 0, y: -100, active: false, timer: 0 }
    const down = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = true; if (e.key === ' ') keys.current['shell'] = true; if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault() }
    const up = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = false; if (e.key === ' ') keys.current['shell'] = false }
    addEventListener('keydown', down); addEventListener('keyup', up)
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      const boost = !!(keys.current['arrowup'] || keys.current['w'] || keys.current['boost'])
      if (!done.current) {
        elapsed += dt; invuln = Math.max(0, invuln - dt)
        const brake = keys.current['arrowdown'] || keys.current['s']
        const speed = brake ? 210 : boost ? 620 : 410
        if (keys.current['arrowleft'] || keys.current['a'] || keys.current['left']) kart.vx -= 1650 * dt
        if (keys.current['arrowright'] || keys.current['d'] || keys.current['right']) kart.vx += 1650 * dt
        kart.vx *= Math.pow(0.001, dt); kart.x = Math.max(310, Math.min(650, kart.x + kart.vx * dt))
        roadY = (roadY + speed * dt) % 480; distance += speed * dt / KART_SCORE.distanceDivisor
        if (Math.random() < 0.65) puffs.push({ x: kart.x + (Math.random() - 0.5) * 44, y: kart.y + 82, life: 0.5, big: boost })
        puffs = puffs.filter(p => (p.life -= dt) > 0).map(p => ({ ...p, y: p.y + 190 * dt }))
        spawn -= dt
        if (spawn <= 0) {
          spawn = 0.6 / (adventure?.hazardRate || 1)
          const roll = Math.random()
          items.push({ x: 330 + Math.random() * 300, y: -50, kind: roll < 0.42 ? 'coin' : roll < 0.68 ? 'barrier' : roll < 0.86 ? 'cone' : 'oil' })
        }
        items = items.filter(it => {
          it.y += speed * dt
          if (Math.abs(it.x - kart.x) < 52 && Math.abs(it.y - kart.y) < 72) {
            if (it.kind === 'coin') { coinsGot++; popups.push({ x: it.x, y: it.y - 36, text: `+${KART_SCORE.coin} COIN`, color: '#fde047', life: 0.8 }); sfx.coin() }
            else if (!invuln) { crashes++; invuln = 1; popups.push({ x: kart.x, y: kart.y - 92, text: `-${KART_SCORE.crashPenalty} CRASH`, color: '#f87171', life: 0.9 }); sfx.crash(); if (it.kind === 'oil') kart.vx += (Math.random() < 0.5 ? -1 : 1) * 380 }
            return false
          }
          return it.y < 600
        })
        for (const r of rivals) {
          r.y += speed * (1 - r.pace) * dt + 52 * dt
          r.vx += Math.sin(elapsed * 1.7 + r.phase) * 300 * dt
          r.vx *= Math.pow(0.02, dt); r.x = Math.max(325, Math.min(635, r.x + r.vx * dt))
          if (r.y > 620) { r.y = -110 - Math.random() * 90; r.x = 340 + Math.random() * 280; r.pace = 0.62 + Math.random() * 0.28 }
          if (!invuln && Math.abs(r.x - kart.x) < 68 && Math.abs(r.y - kart.y) < 120) {
            crashes++; invuln = 1; popups.push({ x: kart.x, y: kart.y - 92, text: `-${KART_SCORE.crashPenalty} CRASH`, color: '#f87171', life: 0.9 }); kart.vx += kart.x < r.x ? -320 : 320; sfx.crash()
          }
        }
        shell.timer = Math.max(0, shell.timer - dt)
        if (!shell.active && shell.timer <= 0 && keys.current['shell']) { shell = { x: kart.x, y: kart.y - 96, active: true, timer: 3 }; keys.current['shell'] = false; sfx.buy() }
        if (shell.active) {
          shell.y -= 660 * dt
          const hitRival = rivals.find(r => Math.abs(r.x - shell.x) < 52 && Math.abs(r.y - shell.y) < 82)
          if (hitRival) { hitRival.y -= 190; hitRival.vx += hitRival.x < 480 ? -320 : 320; shellHits++; popups.push({ x: hitRival.x, y: hitRival.y - 82, text: `+${KART_SCORE.shellHit} SHELL HIT`, color: '#a3e635', life: 1 }); shell.active = false; sfx.coin() }
          else if (shell.y < -40) shell.active = false
        }
        finalScore.current = Math.max(0, distance + coinsGot * KART_SCORE.coin + shellHits * KART_SCORE.shellHit - crashes * KART_SCORE.crashPenalty)
        popups = popups.filter(pp => (pp.life -= dt) > 0).map(pp => ({ ...pp, y: pp.y - 48 * dt }))
        setHud({ left: adventure ? 0 : Math.max(0, Math.ceil(60 - elapsed)), score: Math.round(finalScore.current), coins: coinsGot, hits: shellHits, crashes, shellReady: !shell.active && shell.timer <= 0 }); onScore(finalScore.current)
        if ((!adventure && elapsed >= 60) || (adventure && (finalScore.current >= adventure.targetScore || crashes >= adventure.crashLimit))) end()
      }
      // track: Kenney grass tiles + asphalt road tiles with curbs
      for (let x = 0; x < 960; x += 480) for (let y = -480 + (roadY % 480); y < 540; y += 480) ctx.drawImage(img.track_grass, x, y, 480, 480)
      for (let y = -480 + roadY; y < 540; y += 480) ctx.drawImage(img.track_asphalt, 252, y, 456, 480)
      for (let y = -480 + roadY; y < 540; y += 480) { ctx.drawImage(img.track_curb, 216, y, 36, 480); ctx.drawImage(img.track_curb, 708, y, 36, 480) }
      ctx.fillStyle = 'rgba(255,255,255,.85)'
      for (const laneX of [400, 560]) for (let y = -90 + (roadY % 90); y < 540; y += 90) ctx.fillRect(laneX - 5, y, 10, 48)
      // parallax trees + tire stacks on the grass
      for (let i = 0; i < 5; i++) {
        const y = ((i * 173 + roadY * 1.0) % 700) - 90
        drawSprite(ctx, img.kart_tree, 105, y, 190, 190)
        drawSprite(ctx, img.kart_tree, 858, y + 86, 170, 170)
        drawSprite(ctx, img.kart_tires, 188, y + 40, 72, 72)
        drawSprite(ctx, img.kart_tires, 772, y + 130, 72, 72)
      }
      for (const it of items) {
        if (it.kind === 'coin') drawSprite(ctx, img.kart_coin, it.x, it.y, Math.floor(elapsed * 6 + it.x) % 2 ? 58 : 30, 58)
        else if (it.kind === 'barrier') drawSprite(ctx, img.kart_barrier, it.x, it.y, 168, 58)
        else if (it.kind === 'cone') drawSprite(ctx, img.kart_cone, it.x, it.y, 66, 66)
        else drawSprite(ctx, img.kart_oil, it.x, it.y, 112, 88, 0, 0.95)
      }
      for (const p of puffs) drawSprite(ctx, p.big ? img.flame : img.smoke, p.x, p.y, p.big ? 74 : 54, p.big ? 70 : 52, 0, Math.max(0, p.life))
      const drawKart = (x: number, y: number, car: string, racer: string, tilt: number, scale = 1, alpha = 1) => {
        ctx.save(); ctx.globalAlpha = alpha * 0.35; ctx.fillStyle = '#000'
        ctx.beginPath(); ctx.ellipse(x + 8, y + 74 * scale, 52 * scale, 16 * scale, 0, 0, 7); ctx.fill(); ctx.restore()
        void racer
        drawSprite(ctx, img[car], x, y, 104 * scale, 156 * scale, tilt, alpha)
      }
      for (const r of rivals) drawKart(r.x, r.y, r.car, r.racer, r.vx / 1100, 0.92)
      if (shell.active) drawSprite(ctx, img.kart_shell, shell.x, shell.y, 58, 58, elapsed * 9)
      if (boost && !done.current) drawSprite(ctx, img.flame, kart.x, kart.y + 104, 92, 88, Math.PI, 0.95)
      drawKart(kart.x, kart.y, 'kart_green', '', kart.vx / 1150, 1, invuln && Math.floor(now / 110) % 2 ? 0.45 : 1)
      for (const pp of popups) { ctx.font = '900 24px Arial'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(pp.text, pp.x, pp.y); ctx.fillStyle = pp.color; ctx.fillText(pp.text, pp.x, pp.y) }
      if (invuln > 0.82) drawSprite(ctx, img.burst, kart.x, kart.y - 30, 170, 174, elapsed * 3, invuln)
      if (!done.current) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', down); removeEventListener('keyup', up) }
  }, [end])

  const press = (k: string, v: boolean) => { keys.current[k] = v }
  return <div className="relative h-full">
    {!adventure && <TimerBar left={hud.left} />}
    {!onlineHud && <div className="pointer-events-none absolute left-3 top-3 z-40 flex gap-2 font-black">
      <span className={`rounded-full bg-black/70 px-3.5 py-1.5 backdrop-blur ${!adventure && hud.left <= 5 ? 'text-red-400' : ''}`}>{adventure ? `Level ${adventure.level} · Crash ${hud.crashes}/${adventure.crashLimit}` : `${hud.left}s`}</span>
      <span className="rounded-full bg-black/70 px-3.5 py-1.5 backdrop-blur">Score {hud.score.toLocaleString()}</span>
      {adventure && <span className="rounded-full bg-black/70 px-3.5 py-1.5 text-lime-300 backdrop-blur">Target {Math.round(opponent.current).toLocaleString()}</span>}
    </div>}
    <div className={`pointer-events-none absolute right-3 z-40 flex gap-2 font-black ${onlineHud ? 'top-[104px]' : 'top-3'}`}>
      <span className="rounded-full bg-black/70 px-3.5 py-1.5 text-yellow-300 backdrop-blur">● {hud.coins} coins</span>
      <span className={`rounded-full bg-black/70 px-3.5 py-1.5 backdrop-blur ${hud.shellReady ? 'text-lime-300' : 'text-neutral-400'}`}>{hud.shellReady ? 'SHELL READY' : `SHELL ${hud.hits} hits`}</span>
    </div>
    <canvas ref={canvasRef} width={960} height={540} className="block h-full w-full bg-green-950" aria-label="Kart Arena battle race: collect coins, shell rivals, avoid hazards" />
    <div className="absolute inset-x-3 bottom-3 z-40 hidden grid-cols-4 gap-2 [@media(pointer:coarse)]:grid">
      {([['left', '← Left'], ['shell', 'SHELL'], ['boost', 'Boost'], ['right', 'Right →']] as const).map(([k, label]) => (
        <button key={k} className={ghost + ' bg-black/60 py-4 touch-none select-none backdrop-blur-sm'}
          onPointerDown={() => press(k, true)} onPointerUp={() => press(k, false)}
          onPointerLeave={() => press(k, false)} onPointerCancel={() => press(k, false)}>{label}</button>
      ))}
    </div>
  </div>
}
