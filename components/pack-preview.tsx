'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lockBodyScroll } from '@/lib/pack-overlay'
import { PREVIEW_RARITY_PACKED } from '@/lib/preview-rarity'

const TIERS = ['Common', 'Rare', 'Epic', 'Legendary']
const TIER_GLOW = ['#a3e635', '#38bdf8', '#c084fc', '#facc15']

export function PackPreview() {
  const [stage, setStage] = useState<'idle'|'sealed'|'tearing'|'revealing'>('idle')
  const [tier, setTier] = useState(0)
  const [tokenId, setTokenId] = useState(0)
  const [shown, setShown] = useState(false)
  const [packLoaded, setPackLoaded] = useState(false)
  const [imgLoaded, setImgLoaded] = useState(false)
  const [retry, setRetry] = useState(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const pushed = useRef(false)

  const close = useCallback((fromPop = false) => {
    timers.current.forEach(clearTimeout); timers.current = []
    setStage('idle'); setShown(false)
    if (!fromPop && pushed.current) { pushed.current = false; window.history.back() }
  }, [])

  useEffect(() => {
    if (stage === 'idle') return
    if (!pushed.current) { window.history.pushState({ frogyPack: true }, ''); pushed.current = true }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    const onPop = () => { pushed.current = false; close(true) }
    const unlock = lockBodyScroll()
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    return () => { unlock(); window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [stage, close])

  function openPreview(i: number) {
    const bytes = Uint8Array.from(atob(PREVIEW_RARITY_PACKED), c => c.charCodeAt(0))
    const pool: number[] = []
    for (let token = 1; token <= 10000; token++) {
      const bit = (token - 1) * 3, byte = bit >> 3, shift = bit & 7
      const value = (bytes[byte] | (bytes[byte + 1] << 8)) >> shift & 7
      if (value === i) pool.push(token)
    }
    let seen: number[] = []
    try { seen = JSON.parse(sessionStorage.getItem('frogy-preview-seen') || '[]') } catch { seen = [] }
    let available = pool.filter(id => !seen.includes(id))
    if (!available.length) { seen = seen.filter(id => !pool.includes(id)); available = pool }
    const pick = new Uint32Array(1); crypto.getRandomValues(pick)
    const id = available[pick[0] % available.length]
    try { sessionStorage.setItem('frogy-preview-seen', JSON.stringify([...seen, id])) } catch {}
    const preload = new Image()
    preload.src = `https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/${id}.gif`
    setTier(i); setTokenId(id); setPackLoaded(false); setImgLoaded(false); setRetry(0)
    setStage('sealed'); setShown(false)
  }

  function tearOpen() {
    setStage('tearing')
    timers.current.push(setTimeout(() => {
      setStage('revealing')
      timers.current.push(setTimeout(() => setShown(true), 700))
    }, 2600))
  }

  return <>
    <style>{`@keyframes frogyFloat{0%,100%{transform:translate3d(0,0,0) rotate(-.4deg)}50%{transform:translate3d(0,-8px,0) rotate(.4deg)}}.frogy-float{animation:frogyFloat 3.2s ease-in-out infinite;will-change:transform}@keyframes packFloat{0%,100%{transform:translate3d(0,0,0) rotate(-.5deg)}50%{transform:translate3d(0,-10px,0) rotate(.5deg)}}@keyframes glowPulse{0%,100%{opacity:.45;transform:scale(.92)}50%{opacity:.9;transform:scale(1.05)}}@keyframes burst{0%{opacity:0;transform:scale(.35)}35%{opacity:1}100%{opacity:0;transform:scale(1.7)}}@keyframes flipIn{0%{opacity:0;transform:perspective(900px) translate3d(0,56px,0) rotateY(92deg) scale(.82)}55%{opacity:1;transform:perspective(900px) translate3d(0,-8px,0) rotateY(-10deg) scale(1.03)}78%{transform:perspective(900px) translate3d(0,3px,0) rotateY(4deg) scale(.995)}100%{opacity:1;transform:perspective(900px) translate3d(0,0,0) rotateY(0) scale(1)}}@keyframes shine{0%{transform:translateX(-130%) skewX(-18deg)}100%{transform:translateX(230%) skewX(-18deg)}}.pack-anim{will-change:transform,opacity;transform:translateZ(0);backface-visibility:hidden}@media (prefers-reduced-motion:reduce){.frogy-float,.pack-anim{animation:none!important;transition:none!important}}`}</style>
    <div>
      <p className="mb-3 text-center text-xs font-semibold text-neutral-400">
        <span className="mr-2 rounded-full border border-amber-300 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-amber-300">Preview demo</span>
        Random demo opening. No mint, no points spent.
      </p>
      <div className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
        {TIERS.map((t, i) => (
          <button key={t} type="button" onClick={() => openPreview(i)} className="group text-center" aria-label={`Open ${t} pack preview demo`}>
            <span className="frogy-float relative block" style={{ animationDelay: `${i * 0.35}s` }}>
              <img alt={`${t} Frogy Pixel pack, 1 card`} src={`/packs/${t.toLowerCase()}.webp`} loading="lazy" decoding="async"
                className="aspect-[448/694] w-full object-contain transition duration-300 group-hover:-translate-y-2 group-hover:rotate-1"
                style={{ filter: `drop-shadow(0 18px 28px ${TIER_GLOW[i]}55)` }} />
              <span className="absolute right-2 top-2 rounded-full border bg-black/85 px-2.5 py-1 text-[11px] font-black tracking-widest text-white shadow-lg" style={{ borderColor: TIER_GLOW[i] }}>1 CARD</span>
            </span>
            <span className="mt-2 block text-center leading-tight">
              <span className="block text-[15px] font-extrabold tracking-wide" style={{ color: TIER_GLOW[i] }}>{t}</span>
              <span className="mt-0.5 block text-[13px] font-semibold text-neutral-300">1 card · tap to open</span>
            </span>
          </button>
        ))}
      </div>
    </div>

    {stage !== 'idle' && createPortal(
      <div role="dialog" aria-modal="true" aria-label={`${TIERS[tier]} pack preview demo`}
        className="fixed inset-0 z-[100] flex h-[100dvh] items-center justify-center overflow-hidden bg-black/95 p-3 text-center text-neutral-100 backdrop-blur-none sm:p-6">
       <div className="my-auto max-h-full w-full max-w-5xl overflow-y-auto overscroll-contain px-1 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="mx-auto flex max-w-5xl items-start justify-between gap-3">
          <button type="button" onClick={() => close()} className="rounded-full border border-neutral-600 bg-neutral-900 px-4 py-2 text-sm font-bold">← Back</button>
          <div className="min-w-0 flex-1 px-1 pt-1">
            <h2 className="break-words text-2xl font-black leading-tight sm:text-3xl" style={{ color: TIER_GLOW[tier] }}>{TIERS[tier]} Pack</h2>
            <p className="mx-auto mt-2 w-fit rounded-full border border-amber-300 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-300">Preview demo · no mint</p>
          </div>
          <button type="button" aria-label="Close pack" onClick={() => close()} className="rounded-full border border-neutral-600 bg-neutral-900 px-4 py-2 text-sm font-bold">Close ×</button>
        </div>

        {(stage === 'sealed' || stage === 'tearing') && (
          <div className="mx-auto mt-4 w-[max(170px,min(92vw,430px,calc((100dvh-205px)*448/694)))]">
            <button type="button" disabled={stage === 'tearing'} onClick={tearOpen}
              className="pack-anim block w-full touch-manipulation transition-transform duration-150 ease-out active:scale-[.96] disabled:cursor-wait">
              <span className="pack-anim relative block aspect-[448/694] w-full" style={{ animation: stage === 'sealed' ? 'packFloat 3.2s ease-in-out infinite' : undefined }}>
                <span aria-hidden className="pack-anim absolute -inset-6 rounded-full"
                  style={{ background: `radial-gradient(circle, ${TIER_GLOW[tier]}66 0%, transparent 65%)`,
                    animation: stage === 'tearing' ? 'burst .95s cubic-bezier(.16,1,.3,1) forwards' : 'glowPulse 2.4s ease-in-out infinite' }} />
                <span className="relative block h-full w-full" style={{ filter: `drop-shadow(0 24px 42px ${TIER_GLOW[tier]}55)` }}>
                  {!packLoaded && stage === 'sealed' && <span className="absolute inset-0 grid animate-pulse place-items-center bg-neutral-900 text-sm font-black tracking-widest text-neutral-400">LOADING PACK…</span>}
                  {stage === 'sealed'
                    ? <img alt={`${TIERS[tier]} sealed pack, 1 card`} src={`/packs/${TIERS[tier].toLowerCase()}.webp`} onLoad={() => setPackLoaded(true)}
                        className={`pack-anim absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${packLoaded ? 'opacity-100' : 'opacity-0'}`} />
                    : <img key={`open-${tier}`} alt={`${TIERS[tier]} pack tearing open`} src={`/packs/${TIERS[tier].toLowerCase()}-open.webp`}
                        className="pack-anim absolute inset-0 h-full w-full object-contain" />}
                  {stage === 'sealed' && <span className="absolute right-3 top-3 z-10 rounded-full border bg-black/85 px-3 py-1 text-xs font-black tracking-widest text-white shadow-lg" style={{ borderColor: TIER_GLOW[tier] }}>1 CARD</span>}
                  {stage === 'sealed' && <img aria-hidden alt="" src={`/packs/${TIERS[tier].toLowerCase()}-open.webp`} className="hidden" />}
                  {stage === 'sealed' && <span aria-hidden className="pack-anim pointer-events-none absolute inset-y-0 w-1/3 bg-white/15 blur-md"
                    style={{ animation: 'shine 2.8s ease-in-out infinite',
                      WebkitMaskImage: `url(/packs/${TIERS[tier].toLowerCase()}.webp)`, maskImage: `url(/packs/${TIERS[tier].toLowerCase()}.webp)`,
                      WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }} />}
                </span>
              </span>
              <span className="mt-3 block font-black" style={{ color: TIER_GLOW[tier] }}>{stage === 'sealed' ? 'TAP TO TEAR OPEN' : 'OPENING…'}</span>
            </button>
          </div>
        )}

        {stage === 'revealing' && (
          <div className="mx-auto mt-4 grid w-[max(200px,min(92vw,384px,calc(100dvh-235px)))] grid-cols-1 gap-3">
            <figure className="pack-anim bg-transparent p-0 text-center" style={{ animation: 'flipIn .8s cubic-bezier(.16,1,.3,1) both' }}>
              <span className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-transparent">
                {!imgLoaded && <span className="absolute inset-0 grid animate-pulse place-items-center px-2 text-xs font-bold text-neutral-400">Loading #{tokenId}…</span>}
                <img alt={`Frogy Pixel #${tokenId}`} loading="eager" decoding="async" onLoad={() => setImgLoaded(true)}
                  onError={() => setRetry(r => r + 1)}
                  className={`relative aspect-square w-full object-cover [image-rendering:pixelated] transition-opacity duration-300 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
                  src={`https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/${tokenId}.gif${retry ? `?retry=${retry}` : ''}`} />
              </span>
              <figcaption className="mt-3 text-base font-bold text-neutral-100">#{tokenId} · {TIERS[tier]}</figcaption>
            </figure>
          </div>
        )}
        {shown && <button type="button" className="mt-6 rounded-full px-6 py-2.5 font-bold" style={{ backgroundColor: '#ffffff', color: '#000000' }} onClick={() => close()}>Close preview</button>}
       </div>
      </div>, document.body)}
  </>
}
