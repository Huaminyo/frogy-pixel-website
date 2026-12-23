'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lockBodyScroll } from '@/lib/pack-overlay'
import { PACK_PRICES_FPUSD, type PackTier } from '@/lib/economy'

const TIERS = Object.keys(PACK_PRICES_FPUSD) as PackTier[]
const TIER_GLOW: Record<PackTier, string> = {
  Common: '#a3e635', Rare: '#38bdf8', Epic: '#c084fc', Legendary: '#facc15',
}

export function PackPreview() {
  const [tier, setTier] = useState<PackTier | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [checking, setChecking] = useState(false)
  const pushed = useRef(false)
  const close = useCallback((fromPop = false) => {
    setTier(null)
    if (!fromPop && pushed.current) { pushed.current = false; window.history.back() }
  }, [])
  useEffect(() => {
    if (!tier) return
    if (!pushed.current) { window.history.pushState({ frogyPack: true }, ''); pushed.current = true }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    const onPop = () => { pushed.current = false; close(true) }
    const unlock = lockBodyScroll()
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    return () => { unlock(); window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [tier, close])

  async function checkPack(next: PackTier) {
    setTier(next); setBalance(null); setChecking(true)
    try {
      const token = localStorage.getItem('frogy-player-token') || undefined
      const r = await fetch('/api/realtime', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'account', playerToken: token }) })
      const data = await r.json()
      if (data.playerToken) localStorage.setItem('frogy-player-token', data.playerToken)
      if (typeof data.balance === 'number') setBalance(data.balance)
    } catch { /* Coming Soon copy below still applies */ }
    setChecking(false)
  }

  const price = tier ? PACK_PRICES_FPUSD[tier] : 0
  const notEnough = balance !== null && balance < price
  return <>
    <style>{`@keyframes frogyFloat{0%,100%{transform:translate3d(0,0,0) rotate(-.4deg)}50%{transform:translate3d(0,-8px,0) rotate(.4deg)}}.frogy-float{animation:frogyFloat 3.2s ease-in-out infinite;will-change:transform}@media (prefers-reduced-motion:reduce){.frogy-float{animation:none!important}}`}</style>
    <div>
      <p className="mb-3 text-center text-xs font-semibold text-neutral-400">Packs · 1 NFT each</p>
      <div className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
        {TIERS.map((t, i) => (
          <button key={t} type="button" onClick={() => checkPack(t)} className="group text-center" aria-label={`Check ${t} pack`}>
            <span className="frogy-float relative block" style={{ animationDelay: `${i * 0.35}s` }}>
              <img alt={`${t} Frogy Pixel pack, 1 card`} src={`/packs/${t.toLowerCase()}.webp`} loading="lazy" decoding="async" className="aspect-[448/694] w-full object-contain transition duration-300 group-hover:-translate-y-2 group-hover:rotate-1" style={{ filter: `drop-shadow(0 18px 28px ${TIER_GLOW[t]}55)` }} />
            </span>
            <span className="mt-2 block text-center leading-tight">
              <span className="block text-[15px] font-extrabold tracking-wide" style={{ color: TIER_GLOW[t] }}>{t}</span>
              <span className="mt-0.5 block text-[13px] font-semibold text-neutral-300">${PACK_PRICES_FPUSD[t].toLocaleString('en-US')} FPUSD · 1 NFT</span>
            </span>
          </button>
        ))}
      </div>
    </div>
    {tier && createPortal(
      <div role="dialog" aria-modal="true" aria-label={`${tier} pack`} className="fixed inset-0 z-[100] flex h-[100dvh] items-center justify-center overflow-hidden bg-black/95 p-3 text-center text-neutral-100 sm:p-6">
        <div className="my-auto w-full max-w-md">
          <img alt={`${tier} sealed pack, 1 card`} src={`/packs/${tier.toLowerCase()}.webp`} className="mx-auto w-[min(62vw,300px)] object-contain" style={{ filter: `drop-shadow(0 24px 42px ${TIER_GLOW[tier]}55)` }} />
          <h3 className="mt-4 text-2xl font-black" style={{ color: TIER_GLOW[tier] }}>{tier} Pack</h3>
          <p className="mt-1 font-bold text-neutral-200">${price.toLocaleString('en-US')} FPUSD · 1 NFT</p>
          <p role="status" className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-neutral-300">
            {checking ? 'Checking your FPUSD balance…' : notEnough ? `Not enough FPUSD. Balance $${balance!.toLocaleString('en-US', { maximumFractionDigits: 2 })} FPUSD.` : 'Coming Soon. Pack redemption is not live yet.'}
          </p>
          <button type="button" className="mt-6 rounded-full bg-white px-6 py-2.5 font-bold text-black" onClick={() => close()}>Close</button>
        </div>
      </div>, document.body)}
  </>
}
