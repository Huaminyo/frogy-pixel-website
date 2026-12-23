'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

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
    const bootTimer = setTimeout(() => setBoot(false), 1500)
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
      {boot && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-neutral-950" role="status" aria-label="Loading Frogy Pixel games">
          <div className="w-64 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={active.art} alt="" className="frogy-float mx-auto aspect-square w-36 object-contain [image-rendering:pixelated]" />
            <p className="mt-2 text-2xl font-black tracking-widest">FROGY PIXEL</p>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full bg-lime-400" style={{ animation: 'frogy-loadbar 1.4s ease forwards' }} /></div>
            <p className="mt-3 text-sm font-bold text-neutral-400" style={{ animation: 'frogy-blink 1s infinite' }}>LOADING ARENA…</p>
          </div>
        </div>
      )}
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

function Trading({ onFinish }: { onFinish: Finish }) {
  const [coins, setCoins] = useState([
    { sym: 'BTC', price: 97400, vol: 0.004 }, { sym: 'ETH', price: 1520, vol: 0.006 },
    { sym: 'SOL', price: 59, vol: 0.009 }, { sym: 'DOGE', price: 0.18, vol: 0.014 },
    { sym: 'PEPE', price: 0.000012, vol: 0.02 },
  ])
  const [cash, setCash] = useState(200)
  const [hold, setHold] = useState<Record<string, number>>({})
  const [left, setLeft] = useState(30)
  const [seeded, setSeeded] = useState(false)
  const done = useRef(false)
  const opponent = useRef(opponentFor('trading'))
  const value = cash + coins.reduce((sum, c) => sum + (hold[c.sym] || 0) * c.price, 0)
  const stateRef = useRef({ value }); stateRef.current = { value }

  const end = useCallback(() => {
    if (done.current) return; done.current = true
    onFinish(stateRef.current.value, opponent.current, '$' + stateRef.current.value.toFixed(2))
  }, [onFinish])

  useEffect(() => {
    // Seed with live market prices; ticks simulate movement during the match.
    fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,dogecoin,pepe&vs_currencies=usd')
      .then(r => r.json())
      .then((d: Record<string, { usd: number }>) => {
        const live: Record<string, number> = { BTC: d.bitcoin?.usd, ETH: d.ethereum?.usd, SOL: d.solana?.usd, DOGE: d.dogecoin?.usd, PEPE: d.pepe?.usd }
        setCoins(cs => cs.map(c => live[c.sym] > 0 ? { ...c, price: live[c.sym] } : c))
      }).catch(() => {}).finally(() => setSeeded(true))
    const seedTimeout = setTimeout(() => setSeeded(true), 2500)
    const tick = setInterval(() => {
      setCoins(cs => cs.map(c => ({ ...c, price: Math.max(c.price * (1 + (Math.random() - 0.48) * c.vol * 2), c.price * 0.5) })))
    }, 600)
    const clock = setInterval(() => setLeft(l => { if (l <= 1) { clearInterval(clock); end(); return 0 } return l - 1 }), 1000)
    return () => { clearInterval(tick); clearInterval(clock); clearTimeout(seedTimeout) }
  }, [end])

  function buy(sym: string, price: number) {
    if (done.current || cash < 50) return
    sfx.buy(); setCash(c => c - 50); setHold(h => ({ ...h, [sym]: (h[sym] || 0) + 50 / price }))
  }
  function sell(sym: string, price: number) {
    const qty = hold[sym] || 0; if (done.current || !qty) return
    sfx.sell(); setCash(c => c + qty * price); setHold(h => ({ ...h, [sym]: 0 }))
  }
  return <div>
    <div className="flex flex-wrap gap-3 font-black">
      <span className="rounded-lg bg-black px-3 py-2">Time {left}s</span>
      <span className="rounded-lg bg-black px-3 py-2">Cash ${cash.toFixed(2)}</span>
      <span className={`rounded-lg px-3 py-2 ${value >= 200 ? 'bg-lime-400 text-black' : 'bg-red-500/20 text-red-200'}`}>Portfolio ${value.toFixed(2)} ({value >= 200 ? '+' : ''}{((value / 200 - 1) * 100).toFixed(2)}%)</span>
      <button className={ghost} onClick={end}>Finish now</button>
    </div>
    <TimerBar left={left} />
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {coins.map(c => { const pos = (hold[c.sym] || 0) * c.price; return (
        <article key={c.sym} className={`rounded-xl bg-black/60 p-4 transition ${pos > 0 ? 'ring-1 ring-lime-400/60' : ''}`}>
          <h3 className="text-xl font-black">{c.sym}</h3>
          <p key={c.price} className="mono frogy-pop mt-1 text-lime-300">${c.price < 0.01 ? c.price.toFixed(8) : c.price.toFixed(2)}</p>
          <p className="mt-2 text-sm text-neutral-400">Position ${pos.toFixed(2)}</p>
          <div className="mt-3 flex gap-2">
            <button className={btn + ' flex-1 px-2'} disabled={!seeded || cash < 50 || left === 0} onClick={() => buy(c.sym, c.price)}>Buy $50</button>
            <button className={ghost + ' flex-1 px-2'} disabled={!pos || left === 0} onClick={() => sell(c.sym, c.price)}>Sell</button>
          </div>
        </article>) })}
    </div>
  </div>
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
