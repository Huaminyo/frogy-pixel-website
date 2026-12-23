'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'

type GameId = 'trading' | 'aim' | 'kart'
const GAMES: { id: GameId; name: string; art: string; rule: string }[] = [
  { id: 'trading', name: 'Trading', art: '/division-art/06-trading-sim-transparent.gif', rule: 'Start with $200 virtual USD. Buy and sell coins for 30 seconds. Highest portfolio wins.' },
  { id: 'aim', name: 'Aim Trainer', art: '/division-art/08-aim-trainer-transparent.gif', rule: 'Hit targets for 30 seconds. Combo hits score more. Misses cost 25 points.' },
  { id: 'kart', name: 'Kart Arena', art: '/division-art/02-kart-arena-transparent.gif', rule: 'Steer with arrow keys, WASD, or touch buttons. Collect coins, dodge barriers, survive 30 seconds.' },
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
`
function TimerBar({ left }: { left: number }) {
  return <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-neutral-800" aria-hidden>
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
  const phase = progress < 28 ? 'WAKING THE FROGS' : progress < 56 ? 'CHARGING THE ARENA' : progress < 84 ? 'SYNCING YOUR RIVAL' : progress < 100 ? 'OPENING THE GATE' : 'READY'
  const sideGames = GAMES.filter(g => g.id !== active.id)

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#030712] text-white" role="status" aria-label="Loading Frogy Pixel games" aria-live="polite">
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
      <div aria-hidden className="absolute bottom-[7%] left-1/2 h-24 w-[min(78vw,620px)] rounded-[50%] border-4 border-lime-300/70 shadow-[0_0_45px_rgba(163,230,53,.65),inset_0_0_45px_rgba(163,230,53,.28)]" style={{ animation: 'frogy-ring 1.8s ease-in-out infinite' }} />
      {LOADING_PARTICLES.map((particle, i) => (
        <span key={i} aria-hidden className="absolute bottom-[8%]" style={{ left: `${particle.left}%`, width: particle.size, height: particle.size, background: particle.color, boxShadow: `0 0 12px ${particle.color}`, '--drift': particle.drift, animation: `frogy-particle ${particle.duration}s linear ${particle.delay}s infinite` } as CSSProperties} />
      ))}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-lime-300/10 to-transparent" style={{ animation: 'frogy-scan 3.8s linear infinite' }} />

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col items-center justify-center px-4 pb-24 pt-8 text-center sm:pb-20">
        <div className="mb-1 flex items-center gap-2 text-[10px] font-black tracking-[.38em] text-lime-300 sm:text-xs">
          <span className="h-2 w-2 animate-pulse bg-lime-300 shadow-[0_0_12px_#a3e635]" /> ARENA ONLINE <span className="h-2 w-2 animate-pulse bg-lime-300 shadow-[0_0_12px_#a3e635]" />
        </div>
        <div className="relative flex items-end justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sideGames[0].art} alt="" className="frogy-float mb-5 hidden aspect-square w-28 object-contain opacity-80 [image-rendering:pixelated] sm:block lg:w-36" style={{ animationDelay: '-.5s' }} />
          <div className="relative">
            <div aria-hidden className="absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-400/25 blur-3xl sm:h-72 sm:w-72" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={active.art} alt="" className="relative aspect-square w-52 object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,.75)] [image-rendering:pixelated] sm:w-72 lg:w-80" style={{ animation: 'frogy-hero 1.7s ease-in-out infinite' }} />
            <div aria-hidden className="absolute -bottom-2 left-1/2 h-5 w-44 rounded-[50%] bg-black blur-md" style={{ animation: 'frogy-shadow 1.7s ease-in-out infinite' }} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sideGames[1].art} alt="" className="frogy-float mb-5 hidden aspect-square w-28 object-contain opacity-80 [image-rendering:pixelated] sm:block lg:w-36" style={{ animationDelay: '-1s' }} />
        </div>

        <h1 className="mt-1 text-4xl font-black leading-none tracking-[.12em] sm:text-6xl" style={{ animation: 'frogy-title 1.8s ease-in-out infinite' }}>FROGY PIXEL</h1>
        <p className="mt-2 text-xs font-black tracking-[.32em] text-lime-200 sm:text-sm">{active.name.toUpperCase()} ARENA</p>

        <div className="mt-6 w-full max-w-xl border-2 border-lime-300/50 bg-black/65 p-3 shadow-[0_0_34px_rgba(132,204,22,.28)] backdrop-blur-sm sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-3 text-[11px] font-black tracking-[.22em] sm:text-xs">
            <span style={{ animation: 'frogy-blink 1s infinite' }}>{phase}…</span>
            <span className="text-lime-300">{progress}%</span>
          </div>
          <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1" aria-hidden>
            {Array.from({ length: 20 }).map((_, i) => (
              <span key={i} className={`h-4 border border-black/60 transition-all duration-150 sm:h-5 ${progress >= (i + 1) * 5 ? 'bg-lime-300 shadow-[0_0_10px_rgba(163,230,53,.8)]' : 'bg-neutral-800'}`} style={{ clipPath: 'polygon(18% 0,100% 0,82% 100%,0 100%)' }} />
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px] font-bold tracking-[.2em] text-neutral-400">
            <span>TRADING</span><span className="text-lime-300">AIM TRAINER</span><span>KART ARENA</span>
          </div>
        </div>
      </div>
    </div>
  )
}

const btn = 'rounded-lg bg-lime-400 px-4 py-2.5 font-black text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40'
const ghost = 'rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 font-bold text-neutral-100 transition hover:border-lime-400 disabled:opacity-40'

function opponentFor(game: GameId) {
  if (game === 'trading') return 198 + Math.random() * 6
  if (game === 'aim') return Math.round(1500 + Math.random() * 900)
  return Math.round(1100 + Math.random() * 700)
}

export default function PlayPage() {
  const [game, setGame] = useState<GameId>('trading')
  const [stake, setStake] = useState(50)
  const [balance, setBalance] = useState(START_FP)
  const [loaded, setLoaded] = useState(false)
  const [matchId, setMatchId] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [result, setResult] = useState('')
  const [boot, setBoot] = useState(true)
  const [count, setCount] = useState(-1) // 3,2,1 then 0=GO flash, -1 idle
  const settledRef = useRef(0)

  useEffect(() => {
    const raw = localStorage.getItem(FP_KEY) ?? localStorage.getItem('frogy-practice-fp')
    const saved = raw === null ? NaN : Number(raw)
    // New players and anyone stuck below the largest stake start topped up.
    setBalance(Number.isFinite(saved) && saved >= 250 ? saved : START_FP)
    setLoaded(true)
    const bootTimer = setTimeout(() => setBoot(false), 2150)
    const q = new URLSearchParams(location.search).get('game')
    if (q === 'aim' || q === 'kart' || q === 'trading') setGame(q)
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
    setBalance(b => b - stake)
    setResult('')
    settledRef.current = -1
    setMatchId(m => m + 1)
    sfx.click(); setCount(3)
  }

  const active = GAMES.find(g => g.id === game)!
  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,#1a2e05_0%,#0a0a0a_55%)] text-neutral-100">
      <style>{KEYFRAMES}</style>
      {boot && <LoadingScreen active={active} />}
      {count >= 0 && (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-black/45">
          <span key={count} className={`frogy-pop text-8xl font-black drop-shadow-[0_0_30px_#a3e635] sm:text-9xl ${count === 0 ? 'text-lime-300' : 'text-white'}`}>{count === 0 ? 'GO!' : count}</span>
        </div>
      )}
      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <a href="/" className="font-black tracking-wide">← FROGY PIXEL</a>
          <div key={balance} className="frogy-pop rounded-full border border-lime-400/50 bg-lime-400/10 px-4 py-1.5 font-black text-lime-300">{balance.toLocaleString()} FP</div>
        </header>
        <h1 className="mt-5 text-3xl font-black sm:mt-8 sm:text-6xl">Play. Win FP.</h1>
        <p className="mt-2 max-w-2xl text-neutral-400">Pick a game, stake FP, beat the rival score. Winner payout is 1.9x stake after the 5% 1v1 rake.</p>

        <div className="mt-5 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
          {GAMES.map(g => (
            <button key={g.id} disabled={playing} onClick={() => { sfx.click(); setGame(g.id); setResult('') }}
              className={`frogy-rise overflow-hidden rounded-2xl border text-left transition duration-200 hover:-translate-y-1 disabled:opacity-60 ${game === g.id ? 'border-lime-400 bg-lime-400/10' : 'border-neutral-800 bg-neutral-900 hover:border-neutral-600'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="block bg-[radial-gradient(circle_at_center,#22330a,#0a0a0a_75%)] p-1.5 sm:p-3"><img src={g.art} alt="" className="mx-auto aspect-square w-full max-w-36 object-contain [image-rendering:pixelated]" /></span>
              <span className="block p-2.5 text-center sm:p-4 sm:text-left"><span className="block text-sm font-black leading-tight sm:text-xl">{g.name}</span>
              <span className="mt-1 hidden text-sm text-neutral-400 sm:block">{g.rule}</span></span>
            </button>
          ))}
        </div>

        <section className="mt-5 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl font-black">{active.name}</h2><p className="text-sm text-neutral-400">{active.rule}</p></div>
            <div className="grid w-full grid-cols-3 gap-2 sm:w-auto sm:min-w-80">
              {STAKES.map(s => <button key={s} disabled={playing} onClick={() => setStake(s)}
                className={(stake === s ? btn : ghost) + ' px-2'}>{s} FP</button>)}
              <button className={btn + ' col-span-3 w-full py-3.5 text-base ' + (!playing && count < 0 ? '[animation:frogy-pulse-ring_1.2s_ease-out_infinite]' : '')} disabled={playing || count >= 0 || balance < stake} onClick={start}>
                {playing ? 'MATCH LIVE' : count >= 0 ? 'GET READY…' : balance < stake ? 'NOT ENOUGH FP' : `START · STAKE ${stake} FP`}
              </button>
              {balance < 250 && !playing && <button className={ghost + ' col-span-3 w-full'} onClick={() => setBalance(START_FP)}>Top up to {START_FP.toLocaleString()} FP</button>}
            </div>
          </div>
          {result && <div role="status" className={`frogy-pop relative mt-4 overflow-hidden rounded-xl border px-4 py-3 font-black ${result.startsWith('WIN') ? 'border-lime-400/60 bg-lime-400/15 text-lime-200' : 'border-red-500/40 bg-red-500/10 text-red-200'}`}>
            {result.startsWith('WIN') && Array.from({ length: 24 }).map((_, i) => (
              <span key={i} aria-hidden className="absolute top-0 h-2 w-1.5" style={{ left: `${(i * 41) % 100}%`, background: ['#a3e635', '#facc15', '#38bdf8', '#f472b6'][i % 4], animation: `frogy-confetti ${0.9 + (i % 5) * 0.15}s ease-in ${i * 0.04}s both` }} />
            ))}
            <span className="relative">{result}</span></div>}
          <div className="mt-5">
            {matchId === 0 || (!playing && count >= 0)
              ? <div className="grid min-h-52 place-items-center rounded-xl bg-black/50 px-4 text-center text-neutral-400 sm:min-h-72"><div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={active.art} alt="" className="frogy-float mx-auto aspect-square w-28 object-contain [image-rendering:pixelated] sm:w-36" />
                <p className="mt-2 font-bold">Choose your stake and start the match.</p></div></div>
              : game === 'trading' ? <Trading key={matchId} onFinish={finish} />
              : game === 'aim' ? <Aim key={matchId} onFinish={finish} />
              : <Kart key={matchId} onFinish={finish} />}
          </div>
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
    { sym: 'BTC', price: 97400, vol: 0.004 }, { sym: 'ETH', price: 1520, vol: 0.006 },
    { sym: 'SOL', price: 59, vol: 0.009 }, { sym: 'DOGE', price: 0.18, vol: 0.014 },
    { sym: 'PEPE', price: 0.000012, vol: 0.02 },
  ])
  const [sel, setSel] = useState('ETH')
  const [cash, setCash] = useState(200)
  const [hold, setHold] = useState<Record<string, number>>({})
  const [left, setLeft] = useState(30)
  const [seeded, setSeeded] = useState(false)
  const [flash, setFlash] = useState('')
  const done = useRef(false)
  const opponent = useRef(opponentFor('trading'))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const history = useRef<Record<string, number[]>>({})
  const value = cash + coins.reduce((sum, c) => sum + (hold[c.sym] || 0) * c.price, 0)
  const stateRef = useRef({ value }); stateRef.current = { value }
  const active = coins.find(c => c.sym === sel)!
  const activePos = (hold[sel] || 0) * active.price
  const pct = (value / 200 - 1) * 100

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
        const next = Math.max(c.price * (1 + (Math.random() - 0.48) * c.vol * 2), c.price * 0.5)
        const h = history.current[c.sym] ?? (history.current[c.sym] = [])
        h.push(next); if (h.length > 60) h.shift()
        return { ...c, price: next }
      }))
    }, 450)
    const clock = setInterval(() => setLeft(l => { if (l <= 1) { clearInterval(clock); end(); return 0 } return l - 1 }), 1000)
    return () => { clearInterval(tick); clearInterval(clock); clearTimeout(seedTimeout) }
  }, [end])

  // Pixel arena chart: stepped candles, grid, glow line, frog marker at last price.
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return
    const ctx = canvas.getContext('2d')!; const W = canvas.width, H = canvas.height
    const data = history.current[sel]?.length > 1 ? history.current[sel] : [active.price, active.price]
    const min = Math.min(...data), max = Math.max(...data), span = (max - min) || max * 0.01
    const y = (v: number) => H - 26 - ((v - min) / span) * (H - 56)
    ctx.imageSmoothingEnabled = false
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#122b06'); sky.addColorStop(0.65, '#0a1403'); sky.addColorStop(1, '#050805')
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H)
    // pixel stars / grid
    ctx.fillStyle = 'rgba(163,230,53,.14)'
    for (let gx = 0; gx < W; gx += 24) ctx.fillRect(gx, 0, 2, H)
    for (let gy = 0; gy < H; gy += 24) ctx.fillRect(0, gy, W, 2)
    ctx.fillStyle = 'rgba(255,255,255,.5)'
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 137) % W, (i * 53) % 90, 3, 3)
    // ground blocks
    for (let gx = 0; gx < W; gx += 24) { ctx.fillStyle = (gx / 24) % 2 ? '#1a3a08' : '#224a0b'; ctx.fillRect(gx, H - 18, 24, 18) }
    ctx.fillStyle = '#a3e635'; ctx.fillRect(0, H - 20, W, 3)
    // candles
    const step = W / 60, cw = Math.max(6, step - 3)
    data.forEach((v, i) => {
      const prev = i ? data[i - 1] : v, up = v >= prev
      const top = Math.min(y(v), y(prev)), bot = Math.max(y(v), y(prev))
      ctx.fillStyle = up ? '#a3e635' : '#ef4444'
      ctx.fillRect(i * step + 1, top, cw, Math.max(6, bot - top))
      ctx.fillRect(i * step + cw / 2, top - 6, 2, Math.max(6, bot - top) + 12)
    })
    // glow line over candles
    ctx.strokeStyle = '#ecfccb'; ctx.lineWidth = 3; ctx.shadowColor = '#a3e635'; ctx.shadowBlur = 10
    ctx.beginPath(); data.forEach((v, i) => { const px = i * step + step / 2; i ? ctx.lineTo(px, y(v)) : ctx.moveTo(px, y(v)) }); ctx.stroke(); ctx.shadowBlur = 0
    // last price marker + coin
    const lx = (data.length - 1) * step + step / 2, ly = y(data[data.length - 1])
    ctx.fillStyle = COIN_STYLE[sel].color; ctx.beginPath(); ctx.arc(lx, ly, 13, 0, 7); ctx.fill()
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke()
    ctx.fillStyle = '#0a0a0a'; ctx.font = '900 15px monospace'; ctx.textAlign = 'center'; ctx.fillText(COIN_STYLE[sel].glyph, lx, ly + 5)
    // price tag
    ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(10, 10, 210, 34)
    ctx.fillStyle = '#a3e635'; ctx.font = '900 20px monospace'; ctx.textAlign = 'left'
    ctx.fillText(`${sel} $${active.price < 0.01 ? active.price.toFixed(8) : active.price.toFixed(2)}`, 18, 34)
  }, [coins, sel, active.price])

  function buy() {
    if (done.current || cash < 50) return
    sfx.buy(); setCash(c => c - 50); setHold(h => ({ ...h, [sel]: (h[sel] || 0) + 50 / active.price }))
    setFlash(`BOUGHT $50 ${sel}`); setTimeout(() => setFlash(''), 900)
  }
  function sell() {
    const qty = hold[sel] || 0; if (done.current || !qty) return
    sfx.sell(); setCash(c => c + qty * active.price); setHold(h => ({ ...h, [sel]: 0 }))
    setFlash(`SOLD ${sel}`); setTimeout(() => setFlash(''), 900)
  }
  return (
    <div className="overflow-hidden rounded-xl border-2 border-lime-500/40 bg-black shadow-[0_0_40px_rgba(163,230,53,.15)]">
      <div className="flex items-center justify-between gap-2 bg-[#0d1f04] px-3 py-2 font-black">
        <span className={`rounded px-2 py-1 text-sm ${left <= 5 ? 'bg-red-500 text-white' : 'bg-lime-400 text-black'}`}>⏱ {left}s</span>
        <span className="text-sm text-neutral-300">CASH <span className="text-white">${cash.toFixed(2)}</span></span>
        <span className={`text-sm sm:text-base ${pct >= 0 ? 'text-lime-300' : 'text-red-400'}`}>${value.toFixed(2)} ({pct >= 0 ? '+' : ''}{pct.toFixed(2)}%)</span>
        <button className="rounded border border-neutral-700 px-2 py-1 text-xs font-bold hover:border-lime-400" onClick={end}>FINISH</button>
      </div>
      <div className="h-1.5 bg-neutral-800"><div className={`h-full transition-[width] duration-1000 ease-linear ${left <= 5 ? 'bg-red-500' : 'bg-lime-400'}`} style={{ width: `${Math.max(0, left / 30 * 100)}%` }} /></div>
      <div className="relative">
        <canvas ref={canvasRef} width={720} height={300} className="block aspect-[720/300] w-full [image-rendering:pixelated]" aria-label={`${sel} live price chart`} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/division-art/06-trading-sim-transparent.gif" alt="" className="frogy-float pointer-events-none absolute bottom-4 right-2 aspect-square w-16 object-contain [image-rendering:pixelated] sm:w-20" />
        {flash && <span className="frogy-pop absolute left-1/2 top-3 -translate-x-1/2 rounded bg-lime-400 px-3 py-1 font-black text-black">{flash}</span>}
        {!seeded && <span className="absolute inset-0 grid place-items-center bg-black/60 font-black tracking-widest text-lime-300" style={{ animation: 'frogy-blink 1s infinite' }}>LOADING PRICES…</span>}
      </div>
      <div className="grid grid-cols-5 border-t-2 border-lime-500/30 bg-[#0a1403]">
        {coins.map(c => { const pos = (hold[c.sym] || 0) * c.price; return (
          <button key={c.sym} onClick={() => { sfx.click(); setSel(c.sym) }} aria-pressed={sel === c.sym}
            className={`flex flex-col items-center gap-0.5 px-1 py-2 transition ${sel === c.sym ? 'bg-lime-400/20 shadow-[inset_0_3px_0_#a3e635]' : 'hover:bg-white/5'}`}>
            <CoinIcon sym={c.sym} size={30} />
            <span className="text-xs font-black">{c.sym}</span>
            <span className="font-mono text-[10px] leading-none text-lime-300">${c.price < 0.01 ? c.price.toFixed(6) : c.price < 1 ? c.price.toFixed(3) : c.price.toFixed(0)}</span>
            <span className={`text-[10px] font-bold leading-none ${pos > 0 ? 'text-lime-300' : 'text-neutral-600'}`}>{pos > 0 ? `$${pos.toFixed(0)} in` : '—'}</span>
          </button>) })}
      </div>
      <div className="grid grid-cols-2 gap-2 bg-black p-2.5">
        <button className="rounded-lg bg-lime-400 py-3.5 text-base font-black text-black shadow-[0_4px_0_#4d7c0f] transition active:translate-y-1 active:shadow-none disabled:opacity-40" disabled={!seeded || cash < 50 || left === 0} onClick={buy}>▲ BUY $50 {sel}</button>
        <button className="rounded-lg bg-red-500 py-3.5 text-base font-black text-white shadow-[0_4px_0_#7f1d1d] transition active:translate-y-1 active:shadow-none disabled:opacity-40" disabled={!activePos || left === 0} onClick={sell}>▼ SELL {activePos ? `$${activePos.toFixed(2)}` : sel}</button>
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
  const [target, setTarget] = useState({ x: 50, y: 50, size: 76 })
  const [popup, setPopup] = useState<{ id: number; x: number; y: number; text: string } | null>(null)
  const [shake, setShake] = useState(0)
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
  function hit(e: React.MouseEvent) {
    e.stopPropagation(); if (done.current) return
    const nextCombo = combo + 1
    const gain = 100 + Math.min(nextCombo - 1, 10) * 10
    sfx.hit(nextCombo); scoreRef.current += gain; setScore(scoreRef.current); setHits(h => h + 1); setCombo(nextCombo)
    setPopup({ id: Date.now(), x: target.x, y: target.y, text: `+${gain}` })
    setTarget({ x: 8 + Math.random() * 84, y: 12 + Math.random() * 76, size: Math.max(44, 82 - nextCombo * 2) })
  }
  function miss() {
    if (done.current) return
    sfx.miss(); setShake(s => s + 1); scoreRef.current = Math.max(0, scoreRef.current - 25); setScore(scoreRef.current)
    setMisses(m => m + 1); setCombo(0)
  }
  return <div>
    <div className="flex flex-wrap gap-3 font-black">
      <span className="rounded-lg bg-black px-3 py-2">Time {left}s</span>
      <span className="rounded-lg bg-black px-3 py-2">Score {score.toLocaleString()}</span>
      <span className="rounded-lg bg-black px-3 py-2">Hits {hits} · Miss {misses}</span>
      <span className="rounded-lg bg-black px-3 py-2">Accuracy {hits + misses ? Math.round(hits / (hits + misses) * 100) : 100}%</span>
      <span key={combo} className="frogy-pop rounded-lg bg-lime-400 px-3 py-2 text-black">Combo x{combo}</span>
      <button className={ghost} onClick={end}>Finish now</button>
    </div>
    <TimerBar left={left} />
    <div onClick={miss} className={`${shake ? 'frogy-shake' : ''} relative mt-4 h-[min(420px,62dvh)] min-h-72 cursor-crosshair overflow-hidden rounded-xl bg-[radial-gradient(circle_at_center,#1a2e05,#000_70%)] touch-manipulation select-none`}>
      <button aria-label="Target" onClick={hit}
        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-lime-300 bg-lime-400/30 shadow-[0_0_35px_#a3e635] transition-all duration-100"
        style={{ left: `${target.x}%`, top: `${target.y}%`, width: target.size, height: target.size }}>
        <span className="absolute inset-[28%] rounded-full bg-lime-300" />
        <span className="absolute inset-[44%] rounded-full bg-black" />
      </button>
      {popup && <span key={popup.id} aria-hidden className="pointer-events-none absolute font-black text-lime-300" style={{ left: `${popup.x}%`, top: `${popup.y}%`, animation: 'frogy-gain .7s ease-out both' }}>{popup.text}</span>}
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
      ctx.save(); ctx.translate(kart.x, kart.y); ctx.rotate(kart.vx / 900)
      ctx.fillStyle = invuln && Math.floor(now / 100) % 2 ? '#737373' : '#84cc16'
      ctx.fillRect(-26, -38, 52, 76); ctx.fillStyle = '#111'; ctx.fillRect(-34, -30, 12, 24); ctx.fillRect(22, -30, 12, 24); ctx.fillRect(-34, 16, 12, 24); ctx.fillRect(22, 16, 12, 24)
      ctx.fillStyle = '#365314'; ctx.fillRect(-18, -12, 36, 30); ctx.fillStyle = '#bef264'; ctx.beginPath(); ctx.arc(-10, -24, 7, 0, 7); ctx.arc(10, -24, 7, 0, 7); ctx.fill()
      ctx.restore()
      if (!done.current) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', down); removeEventListener('keyup', up) }
  }, [end])

  const press = (k: string, v: boolean) => { keys.current[k] = v }
  return <div>
    <div className="flex flex-wrap gap-3 font-black">
      <span className="rounded-lg bg-black px-3 py-2">Time {hud.left}s</span>
      <span className="rounded-lg bg-black px-3 py-2">Score {hud.score.toLocaleString()}</span>
      <span className="rounded-lg bg-black px-3 py-2">Coins {hud.coins} · Crashes {hud.crashes}</span>
      <span className="rounded-lg bg-black px-3 py-2">Speed {hud.speed} km/h</span>
      <button className={ghost} onClick={end}>Finish now</button>
    </div>
    <TimerBar left={hud.left} />
    <canvas ref={canvasRef} width={720} height={440} className="mt-4 aspect-[720/440] w-full rounded-xl bg-green-950" />
    <div className="mt-3 grid grid-cols-3 gap-2 sm:hidden">
      {([['left', '← Left'], ['boost', 'Boost'], ['right', 'Right →']] as const).map(([k, label]) => (
        <button key={k} className={ghost + ' py-4 touch-none select-none'}
          onPointerDown={() => press(k, true)} onPointerUp={() => press(k, false)}
          onPointerLeave={() => press(k, false)} onPointerCancel={() => press(k, false)}>{label}</button>
      ))}
    </div>
  </div>
}
