'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { GameIcon } from '@/components/game-icon'

type GameId = 'trading' | 'aim' | 'kart'
const GAMES: { id: GameId; name: string; rule: string }[] = [
  { id: 'trading', name: 'Trading', rule: 'Start with $200 virtual USD. Buy and sell coins for 60 seconds. Highest portfolio wins.' },
  { id: 'aim', name: 'Aim Trainer', rule: 'Hit targets for 30 seconds. Combo hits score more. Misses cost 25 points.' },
  { id: 'kart', name: 'Kart Arena', rule: 'Battle rival karts for 30 seconds. Steer with arrow keys, WASD, or touch buttons. Grab coins, dodge barriers and rivals.' },
]
const STAKES = [50, 100, 250]
const START_FP = 5000
const FP_KEY = 'frogy-play-fp-v2'
let audioCtx: AudioContext | null = null
function beep(freq: number, dur = 0.09, type: OscillatorType = 'square', vol = 0.04, delay = 0) {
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
@keyframes frogy-loadbar{from{width:4%}to{width:100%}}
@keyframes frogy-blink{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes frogy-star{0%,100%{opacity:.2;transform:scale(.7)}50%{opacity:1;transform:scale(1.35)}}
@keyframes frogy-particle{0%{transform:translate3d(0,24px,0) rotate(0);opacity:0}14%{opacity:1}82%{opacity:.9}100%{transform:translate3d(var(--drift),-72vh,0) rotate(260deg);opacity:0}}
@keyframes frogy-cloud{from{transform:translateX(-18vw)}to{transform:translateX(112vw)}}
@keyframes frogy-floor{from{background-position:0 0,0 0}to{background-position:0 56px,56px 0}}
@keyframes frogy-ring{0%,100%{transform:translateX(-50%) scaleX(1);opacity:.55}50%{transform:translateX(-50%) scaleX(1.08);opacity:1}}
@keyframes frogy-hero{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-16px) scale(1.025)}}
@keyframes frogy-shadow{0%,100%{transform:translateX(-50%) scaleX(1);opacity:.55}50%{transform:translateX(-50%) scaleX(.72);opacity:.28}}
@keyframes frogy-scan{from{transform:translateY(-120%)}to{transform:translateY(120vh)}}
@keyframes frogy-title{0%,100%{text-shadow:0 4px 0 #365314,0 0 24px rgba(163,230,53,.35)}50%{text-shadow:0 4px 0 #365314,0 0 44px rgba(163,230,53,.8)}}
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
  return <div className="mt-2 h-2 shrink-0 overflow-hidden rounded-full bg-neutral-800" aria-hidden>
    <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${left <= 5 ? 'bg-red-500' : 'bg-lime-400'}`} style={{ width: `${Math.max(0, left / 30 * 100)}%` }} />
  </div>
}
const LOADING_STARS = Array.from({ length: 84 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  top: (i * 23 + 7) % 58,
  size: i % 7 === 0 ? 4 : i % 3 === 0 ? 3 : 2,
  delay: (i % 17) * 0.17,
  color: ['#ecfccb', '#a3e635', '#fde68a', '#7dd3fc'][i % 4],
}))
const LOADING_PARTICLES = Array.from({ length: 42 }, (_, i) => ({
  left: (i * 29 + 5) % 100,
  size: 3 + (i % 4) * 2,
  delay: -(i % 14) * 0.42,
  duration: 3.4 + (i % 6) * 0.55,
  drift: `${((i * 19) % 121) - 60}px`,
  color: ['#a3e635', '#facc15', '#38bdf8', '#f472b6', '#4ade80'][i % 5],
}))
const LOADING_BUILDINGS = Array.from({ length: 22 }, (_, i) => ({
  width: 34 + ((i * 17) % 46),
  height: 54 + ((i * 41) % 138),
  delay: (i % 9) * 0.22,
}))

function PixelCloud({ top, delay, scale = 1 }: { top: string; delay: string; scale?: number }) {
  return (
    <div aria-hidden className="absolute left-0 opacity-25" style={{ top, transform: `scale(${scale})`, animation: `frogy-cloud ${24 + scale * 7}s linear ${delay} infinite` }}>
      <div className="relative h-5 w-32 bg-emerald-100 [clip-path:polygon(12%_100%,12%_55%,28%_55%,28%_25%,58%_25%,58%_0,82%_0,82%_38%,100%_38%,100%_100%)]" />
      <div className="ml-5 h-2 w-24 bg-lime-300/70" />
    </div>
  )
}

function LoadingScreen({ active }: { active: typeof GAMES[number] }) {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const started = performance.now()
    const timer = window.setInterval(() => {
      const next = Math.min(100, Math.round((performance.now() - started) / 18))
      setProgress(next)
      if (next >= 100) window.clearInterval(timer)
    }, 30)
    return () => window.clearInterval(timer)
  }, [])
  const phase = progress < 28 ? 'WARMING UP' : progress < 56 ? 'CHARGING THE ARENA' : progress < 84 ? 'SYNCING YOUR RIVAL' : progress < 100 ? 'OPENING THE GATE' : 'READY'

  return (
    <div className="absolute inset-0 z-50 overflow-hidden bg-[#030712] text-white" role="status" aria-label="Loading Frogy Pixel games" aria-live="polite">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(101,163,13,.42),transparent_34%),radial-gradient(circle_at_14%_16%,rgba(56,189,248,.2),transparent_28%),radial-gradient(circle_at_86%_12%,rgba(217,70,239,.16),transparent_26%),linear-gradient(180deg,#020617_0%,#07130a_52%,#020617_100%)]" />
      <div aria-hidden className="absolute inset-0 opacity-[.13] [background-image:linear-gradient(rgba(163,230,53,.55)_1px,transparent_1px),linear-gradient(90deg,rgba(163,230,53,.55)_1px,transparent_1px)] [background-size:34px_34px]" />
      {LOADING_STARS.map((star, i) => (
        <span key={i} aria-hidden className="absolute" style={{ left: `${star.left}%`, top: `${star.top}%`, width: star.size, height: star.size, background: star.color, boxShadow: `0 0 10px ${star.color}`, animation: `frogy-star ${1.5 + (i % 5) * .28}s ease-in-out ${star.delay}s infinite` }} />
      ))}
      <div aria-hidden className="absolute right-[8%] top-[7%] h-16 w-16 bg-amber-100 shadow-[0_0_42px_rgba(254,240,138,.55)] [clip-path:polygon(28%_0,72%_0,72%_14%,88%_14%,88%_30%,100%_30%,100%_72%,88%_72%,88%_88%,72%_88%,72%_100%,28%_100%,28%_88%,12%_88%,12%_72%,0_72%,0_30%,12%_30%,12%_14%,28%_14%)] sm:h-24 sm:w-24">
        <span className="absolute left-[24%] top-[30%] h-3 w-3 bg-amber-200/80" /><span className="absolute left-[62%] top-[58%] h-4 w-4 bg-amber-200/70" />
      </div>
      <PixelCloud top="13%" delay="-9s" scale={1} />
      <PixelCloud top="24%" delay="-19s" scale={0.72} />
      <PixelCloud top="6%" delay="-15s" scale={1.28} />

      <div aria-hidden className="absolute inset-x-0 bottom-[21%] flex items-end justify-center gap-1 opacity-70 sm:bottom-[19%]">
        {LOADING_BUILDINGS.map((building, i) => (
          <span key={i} className="relative shrink-0 border-t-2 border-lime-300/25 bg-[#07130d]" style={{ width: building.width, height: building.height, backgroundImage: 'radial-gradient(circle,#fde68a 1.5px,transparent 1.8px),radial-gradient(circle,#a3e635 1.2px,transparent 1.6px)', backgroundSize: '17px 23px,23px 29px', backgroundPosition: `${i % 7}px ${i % 11}px,${i % 5}px ${i % 13}px` }} />
        ))}
      </div>
      <div aria-hidden className="absolute inset-x-[-25%] bottom-[-13%] h-[38%] origin-bottom border-t-4 border-lime-300/70 bg-[#06130a] opacity-95" style={{ transform: 'perspective(460px) rotateX(62deg)', backgroundImage: 'linear-gradient(rgba(163,230,53,.5) 2px,transparent 2px),linear-gradient(90deg,rgba(163,230,53,.42) 2px,transparent 2px)', backgroundSize: '56px 56px', animation: 'frogy-floor 1.15s linear infinite', boxShadow: '0 -18px 70px rgba(132,204,22,.35)' }} />
      <div aria-hidden className="absolute bottom-[7%] left-1/2 h-24 w-[620px] rounded-[50%] border-4 border-lime-300/70 shadow-[0_0_45px_rgba(163,230,53,.65),inset_0_0_45px_rgba(163,230,53,.28)]" style={{ animation: 'frogy-ring 1.8s ease-in-out infinite' }} />
      {LOADING_PARTICLES.map((particle, i) => (
        <span key={i} aria-hidden className="absolute bottom-[8%]" style={{ left: `${particle.left}%`, width: particle.size, height: particle.size, background: particle.color, boxShadow: `0 0 12px ${particle.color}`, '--drift': particle.drift, animation: `frogy-particle ${particle.duration}s linear ${particle.delay}s infinite` } as CSSProperties} />
      ))}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-lime-300/10 to-transparent" style={{ animation: 'frogy-scan 3.8s linear infinite' }} />

      <div className="relative z-10 mx-auto flex h-full w-full max-w-5xl flex-col items-center justify-center overflow-hidden px-4 py-2 text-center">
        <div className="mb-1 flex items-center gap-2 text-[10px] font-black tracking-[.38em] text-lime-300 sm:text-xs">
          <span className="h-2 w-2 animate-pulse bg-lime-300 shadow-[0_0_12px_#a3e635]" /> ARENA ONLINE <span className="h-2 w-2 animate-pulse bg-lime-300 shadow-[0_0_12px_#a3e635]" />
        </div>
        <div className="relative flex items-end justify-center">
          <div className="relative">
            <div aria-hidden className="absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-400/25 blur-3xl sm:h-72 sm:w-72" />
            <GameIcon id={active.id} className="relative aspect-[16/10] w-[380px] overflow-hidden rounded-2xl border-2 border-lime-300/50 shadow-[0_18px_45px_rgba(0,0,0,.75)]" />
            <div aria-hidden className="absolute -bottom-2 left-1/2 h-5 w-44 rounded-[50%] bg-black blur-md" style={{ animation: 'frogy-shadow 1.7s ease-in-out infinite' }} />
          </div>
        </div>

        <h1 className="mt-1 text-3xl font-black leading-none tracking-[.12em] sm:text-5xl" style={{ animation: 'frogy-title 1.8s ease-in-out infinite' }}>FROGY PIXEL</h1>
        <p className="mt-2 text-xs font-black tracking-[.32em] text-lime-200 sm:text-sm">{active.name.toUpperCase()} ARENA</p>

        <div className="mt-3 w-full max-w-xl border-2 border-lime-300/50 bg-black/65 p-3 shadow-[0_0_34px_rgba(132,204,22,.28)] backdrop-blur-sm sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-3 text-[11px] font-black tracking-[.22em] sm:text-xs">
            <span style={{ animation: 'frogy-blink 1s infinite' }}>{phase}…</span>
            <span className="text-lime-300">{progress}%</span>
          </div>
          <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1" aria-hidden>
            {Array.from({ length: 20 }).map((_, i) => (
              <span key={i} className={`h-4 border border-black/60 transition-all duration-150 sm:h-5 ${progress >= (i + 1) * 5 ? 'bg-lime-300 shadow-[0_0_10px_rgba(163,230,53,.8)]' : 'bg-neutral-800'}`} style={{ clipPath: 'polygon(18% 0,100% 0,82% 100%,0 100%)' }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const btn = 'rounded-lg bg-lime-400 px-4 py-2.5 font-black text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40'
const ghost = 'rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 font-bold text-neutral-100 transition hover:border-lime-400 disabled:opacity-40'

function opponentFor(game: GameId) {
  if (game === 'trading') return 196 + Math.random() * 10
  if (game === 'aim') return Math.round(1500 + Math.random() * 900)
  return Math.round(1100 + Math.random() * 700)
}


function forceLandscapeFullscreen() {
  // Best effort: browsers only grant this after a user gesture, so this is
  // retried on the first tap. The CSS rotation covers portrait regardless.
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }
    const fs = document.fullscreenElement ? Promise.resolve() : (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.())
    Promise.resolve(fs).then(() => {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
      return orientation.lock?.('landscape')
    }).catch(() => {})
  } catch { /* CSS forced landscape still applies */ }
}

export function PlayGame({ gameId }: { gameId: GameId }) {
  const game = gameId
  const [stake, setStake] = useState(50)
  const [balance, setBalance] = useState(START_FP)
  const [loaded, setLoaded] = useState(false)
  const [matchId, setMatchId] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [result, setResult] = useState('')
  const [boot, setBoot] = useState(true)
  const [count, setCount] = useState(-1) // 3,2,1 then 0=GO flash, -1 idle
  const settledRef = useRef(0)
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
    const raw = localStorage.getItem(FP_KEY) ?? localStorage.getItem('frogy-practice-fp')
    const saved = raw === null ? NaN : Number(raw)
    // New players and anyone stuck below the largest stake start topped up.
    setBalance(Number.isFinite(saved) && saved >= 250 ? saved : START_FP)
    setLoaded(true)
    forceLandscapeFullscreen()
    const onGesture = () => forceLandscapeFullscreen()
    window.addEventListener('pointerdown', onGesture, { once: true })
    window.addEventListener('keydown', onGesture, { once: true })
    const bootTimer = setTimeout(() => setBoot(false), 2150)
    return () => { clearTimeout(bootTimer); window.removeEventListener('pointerdown', onGesture); window.removeEventListener('keydown', onGesture) }
  }, [])
  useEffect(() => { if (loaded) localStorage.setItem(FP_KEY, String(balance)) }, [balance, loaded])
  useEffect(() => {
    if (count <= 0) return
    sfx.count()
    const t = setTimeout(() => {
      if (count === 1) { setCount(0); sfx.go(); setPlaying(true); setTimeout(() => setCount(-1), 450) }
      else setCount(count - 1)
    }, 650)
    return () => clearTimeout(t)
  }, [count])

  const finish = useCallback((score: number, opponent: number, label: string) => {
    if (settledRef.current === matchId) return
    settledRef.current = matchId
    setPlaying(false)
    const win = score > opponent
    if (win) sfx.win(); else sfx.lose()
    const payout = win ? Math.floor(stake * 1.9) : 0
    if (payout) setBalance(b => b + payout)
    setResult(`${win ? 'WIN' : 'LOSS'} · You ${label} vs rival ${game === 'trading' ? '$' + opponent.toFixed(2) : Math.round(opponent).toLocaleString()} · ${win ? `+${payout} FP payout (5% rake)` : `-${stake} FP`}`)
  }, [game, matchId, stake])

  function start() {
    if (playing || count >= 0 || balance < stake) return
    forceLandscapeFullscreen()
    setBalance(b => b - stake)
    setResult('')
    settledRef.current = -1
    setMatchId(m => m + 1)
    sfx.click(); setCount(3)
  }

  const active = GAMES.find(g => g.id === game)!
  return (
    <main className="fixed inset-0 overflow-hidden bg-black text-neutral-100">
      <style>{KEYFRAMES}</style>
      <div className="frogy-game-stage flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,#1a2e05_0%,#0a0a0a_55%)]"
        style={{ transform: `translate(-50%,-50%) rotate(${fit.portrait ? 90 : 0}deg) scale(${fit.scale})` }}>
      {boot && <LoadingScreen active={active} />}
      {count >= 0 && (
        <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center bg-black/45">
          <span key={count} className={`frogy-pop text-8xl font-black drop-shadow-[0_0_30px_#a3e635] sm:text-9xl ${count === 0 ? 'text-lime-300' : 'text-white'}`}>{count === 0 ? 'GO!' : count}</span>
        </div>
      )}
      <header className="flex shrink-0 items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4">
        <a href="/play" aria-label="Back to games" className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 font-black hover:border-lime-400">←</a>
        <h1 className="min-w-0 truncate text-lg font-black sm:text-2xl">{active.name}</h1>
        <span className="hidden min-w-0 flex-1 truncate text-xs text-neutral-400 lg:block">{active.rule}</span>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {STAKES.map(s => <button key={s} disabled={playing} onClick={() => setStake(s)}
            className={(stake === s ? btn : ghost) + ' px-2.5 py-1.5 text-sm sm:px-3'}>{s} FP</button>)}
          <button className={btn + ' px-3 py-1.5 text-sm sm:px-5 sm:text-base ' + (!playing && count < 0 ? '[animation:frogy-pulse-ring_1.2s_ease-out_infinite]' : '')} disabled={playing || count >= 0 || balance < stake} onClick={start}>
            {playing ? 'MATCH LIVE' : count >= 0 ? 'GET READY…' : balance < stake ? 'NOT ENOUGH FP' : `START · ${stake} FP`}
          </button>
          {balance < 250 && !playing && <button className={ghost + ' px-2.5 py-1.5 text-sm'} onClick={() => setBalance(START_FP)}>Top up</button>}
          <div key={balance} className="frogy-pop rounded-full border border-lime-400/50 bg-lime-400/10 px-3 py-1 font-black text-lime-300">{balance.toLocaleString()} FP</div>
        </div>
      </header>

      <section className="relative min-h-0 flex-1 px-2 pb-2 sm:px-3 sm:pb-3">
        {result && <div role="status" className={`frogy-pop absolute left-1/2 top-3 z-30 w-[560px] max-w-[92%] -translate-x-1/2 overflow-hidden rounded-xl border px-4 py-3 text-center font-black shadow-2xl ${result.startsWith('WIN') ? 'border-lime-400/60 bg-[#16290a]/95 text-lime-200' : 'border-red-500/40 bg-[#2a0d0d]/95 text-red-200'}`}>
          {result.startsWith('WIN') && Array.from({ length: 24 }).map((_, i) => (
            <span key={i} aria-hidden className="absolute top-0 h-2 w-1.5" style={{ left: `${(i * 41) % 100}%`, background: ['#a3e635', '#facc15', '#38bdf8', '#f472b6'][i % 4], animation: `frogy-confetti ${0.9 + (i % 5) * 0.15}s ease-in ${i * 0.04}s both` }} />
          ))}
          <span className="relative">{result}</span></div>}
        {matchId === 0 || (!playing && count >= 0)
          ? <div className="relative grid h-full place-items-center overflow-hidden rounded-xl bg-black/50 px-4 text-center text-neutral-400">
              <GameIcon id={active.id} className="absolute inset-0 h-full w-full" />
              <p className="relative rounded-lg bg-black/70 px-4 py-2 font-black text-neutral-100">Choose your stake and start the match.</p>
            </div>
          : game === 'trading' ? <Trading key={matchId} onFinish={finish} />
          : game === 'aim' ? <Aim key={matchId} onFinish={finish} />
          : <Kart key={matchId} onFinish={finish} />}
      </section>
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

function Trading({ onFinish }: { onFinish: Finish }) {
  const [coins, setCoins] = useState([
    { sym: 'BTC', price: 97400, vol: 0.003 }, { sym: 'ETH', price: 1520, vol: 0.0045 },
    { sym: 'SOL', price: 59, vol: 0.007 }, { sym: 'DOGE', price: 0.18, vol: 0.01 },
    { sym: 'PEPE', price: 0.000012, vol: 0.015 },
  ])
  const [sel, setSel] = useState('ETH')
  const [cash, setCash] = useState(200)
  const [positions, setPositions] = useState<Record<string, { qty: number; entry: number; cost: number }>>({})
  const [left, setLeft] = useState(60)
  const [seeded, setSeeded] = useState(false)
  const [lastTrade, setLastTrade] = useState('No position yet. Buy $50 to open a position.')
  const done = useRef(false)
  const opponent = useRef(opponentFor('trading'))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const history = useRef<Record<string, number[]>>({})
  const value = cash + coins.reduce((sum, c) => sum + (positions[c.sym]?.qty || 0) * c.price, 0)
  const totalPnl = value - 200
  const stateRef = useRef({ value }); stateRef.current = { value }
  const active = coins.find(c => c.sym === sel)!
  const pos = positions[sel]
  const posValue = pos ? pos.qty * active.price : 0
  const posPnl = pos ? posValue - pos.cost : 0
  const posPct = pos ? (active.price / pos.entry - 1) * 100 : 0
  const fmt = (v: number) => v < 0.001 ? v.toFixed(8) : v < 1 ? v.toFixed(4) : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const signed = (v: number) => `${v >= 0 ? '+' : '-'}$${Math.abs(v).toFixed(2)}`
  const end = useCallback(() => {
    if (done.current) return; done.current = true
    onFinish(stateRef.current.value, opponent.current, '$' + stateRef.current.value.toFixed(2))
  }, [onFinish])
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
    const clock = setInterval(() => setLeft(l => { if (l <= 1) { clearInterval(clock); end(); return 0 } return l - 1 }), 1000)
    return () => { clearInterval(tick); clearInterval(clock); clearTimeout(seedTimeout) }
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
      ctx.fillStyle = '#2962ff'; ctx.fillRect(8, yy - 22, 178, 19)
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Inter, Arial, sans-serif'
      ctx.fillText(`ENTRY ${fmt(entry)}`, 14, yy - 8)
    }
    const ly = y(active.price)
    ctx.strokeStyle = 'rgba(209,212,220,.45)'; ctx.setLineDash([3, 4])
    ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(plotW, ly); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = data.length > 1 && active.price >= data[data.length - 2] ? '#089981' : '#f23645'
    ctx.fillRect(plotW + 2, ly - 11, 88, 22)
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Inter, Arial, sans-serif'; ctx.fillText(fmt(active.price), plotW + 8, ly + 4)
  }, [coins, sel, active.price, positions])
  function buy() {
    if (done.current || cash < 50) return
    sfx.buy(); setCash(c => c - 50)
    setPositions(p => {
      const old = p[sel], qty = 50 / active.price
      const totalQty = (old?.qty || 0) + qty, cost = (old?.cost || 0) + 50
      return { ...p, [sel]: { qty: totalQty, cost, entry: cost / totalQty } }
    })
    setLastTrade(`Bought $50 ${sel} at $${fmt(active.price)}`)
  }
  function sell() {
    if (done.current || !pos) return
    sfx.sell(); setCash(c => c + posValue)
    setLastTrade(`Sold ${sel} for $${posValue.toFixed(2)} · PnL ${signed(posPnl)}`)
    setPositions(p => { const next = { ...p }; delete next[sel]; return next })
  }
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md border border-[#2a2e39] bg-[#131722] text-[#d1d4dc]">
      <div className="flex h-11 shrink-0 items-center gap-4 border-b border-[#2a2e39] bg-[#1e222d] px-3 text-[13px]">
        <strong className="text-[15px] text-white">{sel} / USD</strong>
        <span className="text-[#787b86]">1m match</span>
        <span className={left <= 10 ? 'font-bold text-[#f23645]' : ''}>{mm} left</span>
        <span className="ml-auto">Cash <strong className="text-white">${cash.toFixed(2)}</strong></span>
        <span>Equity <strong className="text-white">${value.toFixed(2)}</strong></span>
        <span className={`font-bold ${totalPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>PnL {signed(totalPnl)}</span>
        <button className="rounded border border-[#434651] px-2 py-1 text-xs font-semibold hover:bg-[#2a2e39]" onClick={end}>Finish</button>
      </div>
      <div className="h-1 shrink-0 bg-[#2a2e39]"><div className={`h-full transition-[width] duration-1000 ease-linear ${left <= 10 ? 'bg-[#f23645]' : 'bg-[#2962ff]'}`} style={{ width: `${left / 60 * 100}%` }} /></div>
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <canvas ref={canvasRef} width={760} height={360} className="block h-full w-full" aria-label={`${sel} price chart`} />
          {!seeded && <span className="absolute inset-0 grid place-items-center bg-[#131722]/80 text-sm font-semibold">Loading prices…</span>}
        </div>
        <aside className="flex w-[238px] shrink-0 flex-col border-l border-[#2a2e39] bg-[#1e222d] p-3 text-[13px]">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#787b86]">Position</div>
          {pos ? <dl className="mt-2 space-y-2">
            <div className="flex justify-between"><dt className="text-[#787b86]">Entry</dt><dd className="font-semibold text-white">${fmt(pos.entry)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#787b86]">Current</dt><dd className="font-semibold text-white">${fmt(active.price)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#787b86]">Invested</dt><dd>${pos.cost.toFixed(2)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#787b86]">Value</dt><dd>${posValue.toFixed(2)}</dd></div>
            <div className="flex justify-between border-t border-[#2a2e39] pt-2"><dt className="text-[#787b86]">Profit / Loss</dt><dd className={`font-bold ${posPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>{signed(posPnl)} ({posPct >= 0 ? '+' : ''}{posPct.toFixed(2)}%)</dd></div>
          </dl> : <p className="mt-2 leading-5 text-[#b2b5be]">No {sel} position.<br />Entry and PnL will appear here after you buy.</p>}
          <div className="mt-auto space-y-2">
            <p className="min-h-10 rounded bg-[#131722] px-2 py-2 text-xs leading-4 text-[#b2b5be]">{lastTrade}</p>
            <button className="w-full rounded bg-[#2962ff] py-3 font-bold text-white hover:bg-[#1e53e5] disabled:opacity-40" disabled={!seeded || cash < 50 || left === 0} onClick={buy}>Buy $50 {sel}</button>
            <button className="w-full rounded bg-[#f23645] py-3 font-bold text-white hover:bg-[#d92c3a] disabled:opacity-40" disabled={!pos || left === 0} onClick={sell}>Sell {pos ? `$${posValue.toFixed(2)}` : sel}</button>
          </div>
        </aside>
      </div>
      <div className="grid h-[58px] shrink-0 grid-cols-5 border-t border-[#2a2e39] bg-[#1e222d]">
        {coins.map(c => { const p = positions[c.sym], pnl = p ? p.qty * c.price - p.cost : 0; return (
          <button key={c.sym} onClick={() => { sfx.click(); setSel(c.sym) }} aria-pressed={sel === c.sym}
            className={`flex flex-col items-center justify-center border-r border-[#2a2e39] px-1 ${sel === c.sym ? 'bg-[#2a2e39] shadow-[inset_0_2px_0_#2962ff]' : 'hover:bg-[#252a36]'}`}>
            <span className="text-[13px] font-bold text-white">{c.sym} <span className="font-normal text-[#b2b5be]">${fmt(c.price)}</span></span>
            <span className={`text-[11px] ${p ? (pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]') : 'text-[#787b86]'}`}>{p ? `Entry $${fmt(p.entry)} · ${signed(pnl)}` : 'No position'}</span>
          </button>) })}
      </div>
    </div>
  )
}

function Aim({ onFinish }: { onFinish: Finish }) {
  const [left, setLeft] = useState(30)
  const [score, setScore] = useState(0)
  const [hits, setHits] = useState(0)
  const [misses, setMisses] = useState(0)
  const [combo, setCombo] = useState(0)
  const [target, setTarget] = useState({ x: 50, y: 42, size: 82 })
  const [popup, setPopup] = useState<{ id: number; x: number; y: number; text: string; bad?: boolean } | null>(null)
  const [shot, setShot] = useState<{ id: number; x: number; y: number; hit: boolean } | null>(null)
  const [shake, setShake] = useState(0)
  const arenaRef = useRef<HTMLDivElement>(null)
  const done = useRef(false)
  const opponent = useRef(opponentFor('aim'))
  const scoreRef = useRef(0)
  const end = useCallback(() => {
    if (done.current) return; done.current = true
    onFinish(scoreRef.current, opponent.current, scoreRef.current.toLocaleString())
  }, [onFinish])
  useEffect(() => {
    const clock = setInterval(() => setLeft(l => { if (l <= 1) { clearInterval(clock); end(); return 0 } return l - 1 }), 1000)
    return () => clearInterval(clock)
  }, [end])
  function coords(e: React.MouseEvent) {
    const r = arenaRef.current?.getBoundingClientRect()
    if (!r) return { x: 50, y: 50 }
    // Portrait phones render the shell rotated 90deg (forced landscape):
    // local +x runs down the screen, local +y runs right-to-left.
    if (window.innerHeight > window.innerWidth) {
      return { x: Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100)), y: Math.min(100, Math.max(0, (r.right - e.clientX) / r.width * 100)) }
    }
    return { x: Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100)), y: Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100)) }
  }
  function fire(e: React.MouseEvent, hitShot: boolean) {
    const c = coords(e); setShot({ id: Date.now() + Math.random(), x: c.x, y: c.y, hit: hitShot }); return c
  }
  function hit(e: React.MouseEvent) {
    e.stopPropagation(); if (done.current) return
    const c = fire(e, true)
    const nextCombo = combo + 1
    const gain = 100 + Math.min(nextCombo - 1, 10) * 10
    sfx.hit(nextCombo); scoreRef.current += gain; setScore(scoreRef.current); setHits(h => h + 1); setCombo(nextCombo)
    setPopup({ id: Date.now(), x: c.x, y: c.y, text: `+${gain}` })
    // spawn clear of the crate/barrier obstacles at the arena edges and floor
    setTarget({ x: 20 + Math.random() * 60, y: 16 + Math.random() * 46, size: Math.max(48, 86 - nextCombo * 2) })
  }
  function penalize(e: React.MouseEvent, label: string) {
    if (done.current) return
    const c = fire(e, false)
    sfx.miss(); setShake(s => s + 1); scoreRef.current = Math.max(0, scoreRef.current - 25); setScore(scoreRef.current)
    setMisses(m => m + 1); setCombo(0)
    setPopup({ id: Date.now(), x: c.x, y: c.y, text: label, bad: true })
  }
  function miss(e: React.MouseEvent) { penalize(e, '-25') }
  function blocked(e: React.MouseEvent) { e.stopPropagation(); penalize(e, 'BLOCKED -25') }
  const crate = "absolute bottom-[13%] z-20 flex items-center justify-center border-4 border-[#3f2d12] bg-[repeating-linear-gradient(45deg,#92600f_0_10px,#7c4a03_10px_20px)] font-black text-[#fde68a] shadow-[0_10px_0_rgba(0,0,0,.45)]"
  return <div className="flex h-full flex-col">
    <div className="flex flex-nowrap gap-2 overflow-x-auto font-black [&>*]:shrink-0">
      <span className="rounded-lg bg-black px-3 py-2">Time {left}s</span>
      <span className="rounded-lg bg-black px-3 py-2">Score {score.toLocaleString()}</span>
      <span className="rounded-lg bg-black px-3 py-2">Hits {hits} · Miss {misses}</span>
      <span className="rounded-lg bg-black px-3 py-2">Accuracy {hits + misses ? Math.round(hits / (hits + misses) * 100) : 100}%</span>
      <span key={combo} className="frogy-pop rounded-lg bg-lime-400 px-3 py-2 text-black">Combo x{combo}</span>
      <button className={ghost} onClick={end}>Finish now</button>
    </div>
    <TimerBar left={left} />
    <div ref={arenaRef} onClick={miss} className={`${shake ? 'frogy-shake' : ''} relative mt-2 min-h-0 flex-1 cursor-crosshair overflow-hidden rounded-xl border-2 border-lime-500/40 bg-[#0a1206] touch-manipulation select-none`}>
      {/* range wall: panels, lights, distance markers */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-[72%] bg-[linear-gradient(180deg,#16240c,#0d1707)]" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-[72%] bg-[repeating-linear-gradient(90deg,transparent_0_54px,rgba(163,230,53,.14)_54px_56px),repeating-linear-gradient(0deg,transparent_0_44px,rgba(163,230,53,.1)_44px_46px)]" />
      {[8, 30, 50, 70, 92].map(x => <span key={x} aria-hidden className="absolute top-2 h-2.5 w-8 -translate-x-1/2 bg-lime-300 shadow-[0_0_18px_#a3e635]" style={{ left: `${x}%` }} />)}
      {['10M', '25M', '50M'].map((d, i) => <span key={d} aria-hidden className="absolute top-6 font-black tracking-widest text-lime-200/50" style={{ left: `${18 + i * 32}%` }}>{d}</span>)}
      {/* floor lanes rushing toward the shooter */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[28%] bg-[#1c2b0e]" style={{ backgroundImage: 'repeating-linear-gradient(0deg,rgba(163,230,53,.35) 0 3px,transparent 3px 44px),repeating-linear-gradient(90deg,transparent 0 70px,rgba(163,230,53,.25) 70px 74px)', animation: 'frogy-lane .5s linear infinite' }} />
      <div aria-hidden className="absolute inset-x-0 bottom-[28%] h-1 bg-lime-400/70 shadow-[0_0_14px_#a3e635]" />
      {/* obstacles: crates + sliding barrier block shots */}
      <div aria-hidden onClick={blocked} className={`${crate} left-[3%] h-20 w-20 text-xs sm:h-24 sm:w-24`}>✕</div>
      <div aria-hidden onClick={blocked} className={`${crate} right-[3%] h-20 w-20 text-xs sm:h-24 sm:w-24`}>✕</div>
      <div aria-hidden onClick={blocked} className="absolute bottom-[30%] left-1/2 z-20 flex h-12 w-36 -translate-x-1/2 items-center justify-center border-4 border-neutral-900 bg-[repeating-linear-gradient(45deg,#facc15_0_14px,#171717_14px_28px)] shadow-[0_8px_0_rgba(0,0,0,.5)]" style={{ animation: 'frogy-obstacle-slide 2.6s ease-in-out infinite' }}>
        <span className="bg-black px-2 py-0.5 text-[10px] font-black tracking-widest text-yellow-300">BARRIER</span>
      </div>
      {/* bullseye target on a stand */}
      <button aria-label="Target" onClick={hit}
        className="absolute z-10 -translate-x-1/2 -translate-y-1/2 touch-manipulation"
        style={{ left: `${target.x}%`, top: `${target.y}%`, width: target.size, height: target.size, animation: 'frogy-target-bob 1.1s ease-in-out infinite' }}>
        <span className="absolute left-1/2 top-full h-14 w-2 -translate-x-1/2 bg-neutral-700" />
        <span className="absolute inset-0 rounded-full border-4 border-neutral-100 bg-neutral-100 shadow-[0_0_28px_rgba(239,68,68,.65)]" />
        <span className="absolute inset-[13%] rounded-full bg-red-600" />
        <span className="absolute inset-[27%] rounded-full bg-neutral-100" />
        <span className="absolute inset-[40%] rounded-full bg-red-600" />
        <span className="absolute inset-[47%] rounded-full bg-yellow-300 shadow-[0_0_10px_#facc15]" />
        <span className="absolute left-1/2 top-[-9px] h-3 w-1 -translate-x-1/2 bg-lime-300" />
        <span className="absolute left-1/2 bottom-[-9px] h-3 w-1 -translate-x-1/2 bg-lime-300" />
        <span className="absolute top-1/2 left-[-9px] h-1 w-3 -translate-y-1/2 bg-lime-300" />
        <span className="absolute top-1/2 right-[-9px] h-1 w-3 -translate-y-1/2 bg-lime-300" />
      </button>
      {/* tracer + impact burst + muzzle */}
      {shot && <svg key={shot.id} aria-hidden className="pointer-events-none absolute inset-0 z-30 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <line x1="50" y1="99" x2={shot.x} y2={shot.y} stroke={shot.hit ? '#fde047' : '#fca5a5'} strokeWidth="0.7" strokeDasharray="120" style={{ animation: 'frogy-shot .28s ease-out both' }} />
      </svg>}
      {shot && <span key={`i${shot.id}`} aria-hidden className="pointer-events-none absolute z-30 text-3xl font-black text-yellow-300" style={{ left: `${shot.x}%`, top: `${shot.y}%`, animation: 'frogy-impact .35s ease-out both' }}>✦</span>}
      <div aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 z-30 -translate-x-1/2">
        {shot && <span key={`m${shot.id}`} className="absolute -top-7 left-1/2 text-3xl text-yellow-300" style={{ animation: 'frogy-muzzle .22s ease-out both' }}>✹</span>}
        <div className="mx-auto h-9 w-3 bg-neutral-800" />
        <div className="h-5 w-24 border-2 border-neutral-950 bg-neutral-700 shadow-[0_4px_0_#000]" />
        <div className="mx-auto h-6 w-10 bg-neutral-900" />
      </div>
      {popup && <span key={popup.id} aria-hidden className={`pointer-events-none absolute z-40 font-black ${popup.bad ? 'text-red-400' : 'text-lime-300'}`} style={{ left: `${popup.x}%`, top: `${popup.y}%`, animation: 'frogy-gain .7s ease-out both' }}>{popup.text}</span>}
    </div>
  </div>
}

function Kart({ onFinish }: { onFinish: Finish }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const keys = useRef<Record<string, boolean>>({})
  const [hud, setHud] = useState({ left: 30, score: 0, coins: 0, crashes: 0, speed: 0 })
  const done = useRef(false)
  const opponent = useRef(opponentFor('kart'))
  const finalScore = useRef(0)
  const end = useCallback(() => {
    if (done.current) return; done.current = true
    onFinish(finalScore.current, opponent.current, Math.round(finalScore.current).toLocaleString())
  }, [onFinish])

  useEffect(() => {
    const canvas = canvasRef.current!, ctx = canvas.getContext('2d')!
    let raf = 0, last = performance.now(), elapsed = 0, road = 0, distance = 0, coinsGot = 0, crashes = 0, invuln = 0
    const kart = { x: 360, y: 340, vx: 0 }
    type Item = { x: number; y: number; kind: 'coin' | 'barrier' }
    let items: Item[] = [], spawn = 0
    type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string }
    let particles: Particle[] = []
    type Rival = { x: number; y: number; vx: number; pace: number; color: string; phase: number }
    let rivals: Rival[] = [
      { x: 220, y: 70, vx: 0, pace: 0.72, color: '#38bdf8', phase: 0 },
      { x: 500, y: 20, vx: 0, pace: 0.82, color: '#f472b6', phase: 2 },
      { x: 360, y: -90, vx: 0, pace: 0.66, color: '#facc15', phase: 4 },
    ]
    let shell = { x: 0, y: -100, active: false, timer: 2.2 }
    const down = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = true; if (e.key.startsWith('Arrow')) e.preventDefault() }
    const up = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = false }
    addEventListener('keydown', down); addEventListener('keyup', up)
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      if (!done.current) {
        elapsed += dt; invuln = Math.max(0, invuln - dt)
        const boost = keys.current['arrowup'] || keys.current['w'] || keys.current['boost']
        const brake = keys.current['arrowdown'] || keys.current['s']
        const speed = brake ? 180 : boost ? 520 : 340
        if (keys.current['arrowleft'] || keys.current['a'] || keys.current['left']) kart.vx -= 1400 * dt
        if (keys.current['arrowright'] || keys.current['d'] || keys.current['right']) kart.vx += 1400 * dt
        kart.vx *= Math.pow(0.001, dt); kart.x = Math.max(150, Math.min(570, kart.x + kart.vx * dt))
        road = (road + speed * dt) % 80; distance += speed * dt / 12
        particles.push({ x: kart.x + (Math.random() - 0.5) * 18, y: kart.y + 42, vx: (Math.random() - 0.5) * 30, vy: 90 + Math.random() * 60, life: 0.45, color: boost ? '#f97316' : '#a3a3a3' })
        particles = particles.filter(pt => (pt.life -= dt) > 0).map(pt => ({ ...pt, x: pt.x + pt.vx * dt, y: pt.y + pt.vy * dt }))
        spawn -= dt
        if (spawn <= 0) { spawn = 0.55; items.push({ x: 170 + Math.random() * 380, y: -40, kind: Math.random() < 0.45 ? 'coin' : 'barrier' }) }
        items = items.filter(it => {
          it.y += speed * dt
          if (Math.abs(it.x - kart.x) < 42 && Math.abs(it.y - kart.y) < 42) {
            if (it.kind === 'coin') { coinsGot++; sfx.coin() }
            else if (!invuln) { crashes++; invuln = 1; sfx.crash() }
            return false
          }
          return it.y < 480
        })
        // Rival battle karts weave, overtake, and bump the player.
        for (const r of rivals) {
          r.y += speed * (1 - r.pace) * dt + 42 * dt
          r.vx += Math.sin(elapsed * 1.7 + r.phase) * 260 * dt
          r.vx *= Math.pow(0.02, dt); r.x = Math.max(165, Math.min(555, r.x + r.vx * dt))
          if (r.y > 500) { r.y = -90 - Math.random() * 80; r.x = 180 + Math.random() * 360; r.pace = 0.62 + Math.random() * 0.28 }
          if (!invuln && Math.abs(r.x - kart.x) < 52 && Math.abs(r.y - kart.y) < 66) {
            crashes++; invuln = 1; kart.vx += kart.x < r.x ? -260 : 260; sfx.crash()
            for (let i = 0; i < 14; i++) particles.push({ x: kart.x, y: kart.y - 20, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 220, life: 0.4, color: '#facc15' })
          }
        }
        shell.timer -= dt
        if (!shell.active && shell.timer <= 0) { shell = { x: kart.x, y: kart.y - 52, active: true, timer: 3.2 } }
        if (shell.active) {
          shell.y -= 560 * dt
          const hitRival = rivals.find(r => Math.abs(r.x - shell.x) < 42 && Math.abs(r.y - shell.y) < 52)
          if (hitRival) {
            hitRival.y -= 150; hitRival.vx += hitRival.x < 360 ? -240 : 240; coinsGot++; shell.active = false; sfx.coin()
            for (let i = 0; i < 16; i++) particles.push({ x: hitRival.x, y: hitRival.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 260, life: 0.45, color: '#22c55e' })
          } else if (shell.y < -30) shell.active = false
        }
        finalScore.current = Math.max(0, distance + coinsGot * 150 - crashes * 200)
        setHud({ left: Math.max(0, Math.ceil(30 - elapsed)), score: Math.round(finalScore.current), coins: coinsGot, crashes, speed: Math.round(speed / 4) })
        if (elapsed >= 30) end()
      }
      // draw
      ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, 720, 440)
      ctx.fillStyle = '#262626'; ctx.fillRect(120, 0, 480, 440)
      ctx.fillStyle = '#facc15'; ctx.fillRect(120, 0, 8, 440); ctx.fillRect(592, 0, 8, 440)
      ctx.fillStyle = '#e5e5e5'
      for (const laneX of [240, 360, 480]) for (let y = -80 + road; y < 440; y += 80) ctx.fillRect(laneX - 4, y, 8, 42)
      for (const it of items) {
        if (it.kind === 'coin') { ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(it.x, it.y, 16, 0, 7); ctx.fill(); ctx.fillStyle = '#854d0e'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('F', it.x, it.y + 5) }
        else { ctx.fillStyle = '#dc2626'; ctx.fillRect(it.x - 34, it.y - 14, 68, 28); ctx.fillStyle = '#fff'; for (let i = -2; i < 3; i++) ctx.fillRect(it.x + i * 16 - 4, it.y - 14, 8, 28) }
      }
      for (const pt of particles) { ctx.globalAlpha = Math.max(0, pt.life * 1.6); ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(pt.x, pt.y, 5, 0, 7); ctx.fill() }
      ctx.globalAlpha = 1
      const drawKart = (x: number, y: number, color: string, tilt: number, scale = 1) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(scale, scale)
        ctx.fillStyle = '#111'; ctx.fillRect(-36, -34, 14, 26); ctx.fillRect(22, -34, 14, 26); ctx.fillRect(-38, 16, 15, 28); ctx.fillRect(23, 16, 15, 28)
        ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-20, 44); ctx.lineTo(-14, -18); ctx.lineTo(0, -50); ctx.lineTo(14, -18); ctx.lineTo(20, 44); ctx.lineTo(9, 52); ctx.lineTo(-9, 52); ctx.closePath(); ctx.fill()
        ctx.strokeStyle = '#050505'; ctx.lineWidth = 4; ctx.stroke()
        ctx.fillStyle = '#111827'; ctx.fillRect(-15, -14, 30, 32)
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(-4, -46, 8, 92)
        ctx.fillStyle = '#111827'; ctx.fillRect(-26, 40, 52, 10)
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(-10, -36, 4, 0, 7); ctx.arc(10, -36, 4, 0, 7); ctx.fill()
        ctx.restore()
      }
      for (const r of rivals) drawKart(r.x, r.y, r.color, r.vx / 850, 0.9)
      if (shell.active) { ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(shell.x, shell.y, 13, 0, 7); ctx.fill(); ctx.strokeStyle = '#ecfccb'; ctx.lineWidth = 4; ctx.stroke() }
      ctx.save(); ctx.translate(kart.x, kart.y); ctx.rotate(kart.vx / 900)
      ctx.fillStyle = invuln && Math.floor(now / 100) % 2 ? '#737373' : '#84cc16'
      ctx.fillRect(-26, -38, 52, 76); ctx.fillStyle = '#111'; ctx.fillRect(-34, -30, 12, 24); ctx.fillRect(22, -30, 12, 24); ctx.fillRect(-34, 16, 12, 24); ctx.fillRect(22, 16, 12, 24)
      ctx.fillStyle = '#111827'; ctx.fillRect(-18, -12, 36, 30); ctx.fillStyle = '#facc15'; ctx.fillRect(-4, -36, 8, 68)
      ctx.restore()
      if (!done.current) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', down); removeEventListener('keyup', up) }
  }, [end])

  const press = (k: string, v: boolean) => { keys.current[k] = v }
  return <div className="flex h-full flex-col">
    <div className="flex flex-nowrap gap-2 overflow-x-auto font-black [&>*]:shrink-0">
      <span className="rounded-lg bg-black px-3 py-2">Time {hud.left}s</span>
      <span className="rounded-lg bg-black px-3 py-2">Score {hud.score.toLocaleString()}</span>
      <span className="rounded-lg bg-black px-3 py-2">Coins {hud.coins} · Crashes {hud.crashes}</span>
      <span className="rounded-lg bg-black px-3 py-2">Speed {hud.speed} km/h</span>
      <button className={ghost} onClick={end}>Finish now</button>
    </div>
    <TimerBar left={hud.left} />
    <canvas ref={canvasRef} width={720} height={440} className="mt-2 min-h-0 w-full flex-1 rounded-xl bg-green-950" />
    <div className="mt-2 hidden grid-cols-3 gap-2 [@media(pointer:coarse)]:grid">
      {([['left', '← Left'], ['boost', 'Boost'], ['right', 'Right →']] as const).map(([k, label]) => (
        <button key={k} className={ghost + ' py-4 touch-none select-none'}
          onPointerDown={() => press(k, true)} onPointerUp={() => press(k, false)}
          onPointerLeave={() => press(k, false)} onPointerCancel={() => press(k, false)}>{label}</button>
      ))}
    </div>
  </div>
}
