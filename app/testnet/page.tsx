'use client'
// Frogy Pixel Sepolia staging. Test FP, simulated quest/match, real testnet mint.
// No real funds, no seed phrase, never enter a private key here.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lockBodyScroll } from '@/lib/pack-overlay'
import { PREVIEW_RARITY_PACKED } from '@/lib/preview-rarity'

const CONTRACT = process.env.NEXT_PUBLIC_TESTNET_CONTRACT ||
  '0x11fb19f6fA8602f9ADAffC3C6E50Bae626Aa6d0d'
const TIERS = ['Common', 'Rare', 'Epic', 'Legendary']
const COSTS = [1000, 2500, 6000, 15000] // old staging values, pending recalculation for 1 NFT packs
const REDEEM_PAUSED = true // live Sepolia contract still mints 5; redeploy required for 1 NFT packs
const GAMES = ['Trading', 'Aim Trainer', 'Kart Arena']
const TIER_GLOW = ['#a3e635', '#38bdf8', '#c084fc', '#facc15']

type Eth = { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> }
const eth = () => (window as unknown as { ethereum?: Eth }).ethereum

export default function TestnetPage() {
  const [wallet, setWallet] = useState('')
  const [sig, setSig] = useState('')
  const [fp, setFp] = useState<number | null>(null)
  const [log, setLog] = useState<string[]>([])
  const [pack, setPack] = useState<{ tokenIds: number[]; rarities: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [questDone, setQuestDone] = useState(false)
  const [stage, setStage] = useState<'idle'|'sealed'|'tearing'|'revealing'>('idle')
  const [packTier, setPackTier] = useState(0)
  const [shown, setShown] = useState(0)
  const busyRef = useRef(false)
  const [imgRetry, setImgRetry] = useState<Record<number, number>>({})
  const [isPreview, setIsPreview] = useState(false)
  const [packLoaded, setPackLoaded] = useState(false)
  const [loadedIds, setLoadedIds] = useState<Record<number, boolean>>({})
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const pushedRef = useRef(false)
  const say = (s: string) => setLog(l => [s, ...l].slice(0, 30))

  const api = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch('/api/testnet', { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, wallet, signature: sig, ...extra }) })
    return res.json()
  }, [wallet, sig])

  async function connect() {
    const e = eth(); if (!e) { say('No wallet found. Install MetaMask or Bitget Wallet.'); return }
    setBusy(true)
    try {
      const accounts = await e.request({ method: 'eth_requestAccounts' }) as string[]
      const w = accounts[0]
      await e.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0xaa36a7' }] })
        .catch(() => say('Switch your wallet to Sepolia (chain 11155111).'))
      const day = new Date().toISOString().slice(0, 10)
      const message = `Frogy Pixel Testnet login\nWallet: ${w.toLowerCase()}\nDay: ${day}\nStaging only. No funds move.`
      const signature = await e.request({ method: 'personal_sign', params: [message, w] }) as string
      setWallet(w); setSig(signature)
      const res = await fetch('/api/testnet', { method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'state', wallet: w, signature }) })
      const data = await res.json()
      if (data.error) say(data.error)
      else { setFp(data.fp); say(`Connected. Test FP balance ${data.fp}. Grant 30,000 test FP applied once.`) }
    } catch { say('Connect or signature cancelled.') }
    setBusy(false)
  }

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true)
    const data = await api(action, extra)
    if (data.error) { if (action === 'quest') setQuestDone(true); say(data.error) }
    else if (action === 'quest') { setQuestDone(true); say(`Simulated quest claimed. +${data.reward} test FP.`) }
    else if (action === 'match') say(`${data.game} simulated match stake ${data.stake}: ${data.win ? `win, payout ${data.payout}` : 'loss'}.`)
    const state = await api('state'); if (!state.error) setFp(state.fp)
    setBusy(false)
    return data
  }

  async function redeemAndClaim(tier: number) {
    if (REDEEM_PAUSED) { say('Pack redeem is paused until the Sepolia contract is redeployed for 1 NFT per pack.'); return }
    if (busyRef.current) return
    if (!window.confirm(`Redeem ${TIERS[tier]} pack for ${COSTS[tier].toLocaleString('en-US')} test FP? This burns test FP once.`)) return
    busyRef.current = true
    setBusy(true); setPack(null)
    const v = await api('redeem', { tier })
    if (!v.ok) { say(v.error || 'Redeem failed.'); busyRef.current = false; setBusy(false); return }
    say(`${TIERS[tier]} pack voucher ready. Confirm claim in wallet, fee 0.001 Sepolia ETH.`)
    try {
      const e = eth()!
      // claimPack(uint8,uint256,uint256,uint256,uint256[5],bytes)
      const { encodeFunctionData } = await import('viem')
      const data = encodeFunctionData({
        abi: [{ type: 'function', name: 'claimPack', stateMutability: 'payable',
          inputs: [{ type: 'uint8' }, { type: 'uint256' }, { type: 'uint256' },
            { type: 'uint256' }, { type: 'uint256[5]' }, { type: 'bytes' }], outputs: [] }],
        functionName: 'claimPack',
        args: [tier, BigInt(v.fpCost), BigInt(v.nonce), BigInt(v.expiry),
          v.tokenIds.map(BigInt), v.signature] })
      const tx = await e.request({ method: 'eth_sendTransaction', params: [{
        from: wallet, to: CONTRACT, value: '0x38d7ea4c68000', data }] }) as string
      say(`Claim sent: ${tx}`)
      say(`Explorer: https://sepolia.etherscan.io/tx/${tx}`)
      setPack({ tokenIds: v.tokenIds, rarities: v.rarities }); setPackTier(tier); setIsPreview(false); setPackLoaded(false); setLoadedIds({}); setStage('sealed'); setShown(0)
    } catch { say('Claim cancelled or failed in wallet. Voucher stays valid until expiry.') }
    const state = await api('state'); if (!state.error) setFp(state.fp)
    busyRef.current = false
    setBusy(false)
  }


  const closePack = useCallback((fromPop = false) => {
    timersRef.current.forEach(clearTimeout); timersRef.current = []
    setStage('idle'); setShown(0)
    if (!fromPop && pushedRef.current) { pushedRef.current = false; window.history.back() }
  }, [])

  useEffect(() => {
    if (stage === 'idle') return
    if (!pushedRef.current) { window.history.pushState({ frogyPack: true }, ''); pushedRef.current = true }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closePack() }
    const onPop = () => { pushedRef.current = false; closePack(true) }
    const unlock = lockBodyScroll()
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    return () => { unlock(); window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [stage, closePack])

  function openPreview(i: number) {
    // Random demo result: exact pack tier, never repeated within this browser session.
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
    const tokenId = available[pick[0] % available.length]
    try { sessionStorage.setItem('frogy-preview-seen', JSON.stringify([...seen, tokenId])) } catch {}
    const preload = new Image()
    preload.src = `https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/${tokenId}.gif`
    setPackTier(i); setIsPreview(true); setPackLoaded(false); setLoadedIds({})
    setPack({ tokenIds: [tokenId], rarities: [TIERS[i]] })
    setStage('sealed'); setShown(0)
  }

  function tearOpen() {
    setStage('tearing')
    timersRef.current.push(setTimeout(() => {
      setStage('revealing')
      timersRef.current.push(setTimeout(() => setShown(1), 700))
    }, 2600))
  }

  const btn = 'rounded bg-lime-400 px-4 py-2 font-bold text-black disabled:opacity-40'
  return (
    <main className="mx-auto max-w-3xl bg-neutral-950 p-6 text-neutral-100"><style>{`@keyframes frogyFloat{0%,100%{transform:translate3d(0,0,0) rotate(-.4deg)}50%{transform:translate3d(0,-8px,0) rotate(.4deg)}}.frogy-float{animation:frogyFloat 3.2s ease-in-out infinite;will-change:transform}@media (prefers-reduced-motion:reduce){.frogy-float{animation:none}}`}</style>
      <h1 className="text-3xl font-black">Frogy Pixel Testnet</h1><p role="status" className="mt-3 rounded-lg border-2 border-amber-300 bg-amber-300 px-4 py-3 text-center text-base font-black uppercase tracking-wide text-black">Redeem paused · contract redeploy pending</p>
      <p className="mt-2 text-neutral-400">Ethereum Sepolia staging, chain 11155111. Not Base Sepolia. Test FP only. Quest and match are
        simulations. Pack claim mints real testnet NFTs. Never share your seed phrase.</p>
      <p className="mt-2 text-sm">Contract {CONTRACT} ·{' '}
        <a className="text-lime-400 underline" href={`https://sepolia.etherscan.io/address/${CONTRACT}`}>Etherscan</a> ·{' '}
        <a className="text-lime-400 underline" href="https://cloud.google.com/application/web3/faucet/ethereum/sepolia">Sepolia faucet</a> ·{' '}
        <a className="text-lime-400 underline" href={`https://sepolia.etherscan.io/token/${CONTRACT}`}>Etherscan NFT</a></p>

      <section className="mt-6 rounded border border-neutral-800 p-4 text-sm leading-6">
        <p><b>How staging works</b></p>
        <p>Connect on Sepolia (chain 11155111) and sign the login message. You get a one time
          grant of 30,000 test FP. Simulated daily quest pays 130 test FP. Simulated matches
          in Trading, Aim Trainer, and Kart Arena stake 50, 100, or 250 test FP.</p>
        <p>Each pack holds 1 NFT, guaranteed at least the pack rarity. Prices and odds are
          being recalculated for single-NFT packs; the old staging costs are not final.
          Pack redeem and claim are paused until the Sepolia contract is redeployed for
          1 NFT per pack, because the live staging contract still mints 5. Preview opening
          below is a demo only. Mythic release is pending final decision and Mythic is not sold as a pack tier. Claim fee was 0.001 Sepolia ETH plus gas in staging.
          Test FP has no value and cannot be withdrawn.</p>
        <p>Example reveal: token 11 metadata and GIF are public at{' '}
          <a className="text-lime-400 underline" href="https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-website@main/public/testnet-metadata/11.json">metadata JSON</a>.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="Frogy Pixel #11 example" className="mt-2 aspect-square w-32 object-contain"
          src="https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/11.gif" />
      </section>

      <section className="mt-8"><h2 className="text-xl font-bold">Pack preview <span className="ml-1 rounded-full border border-amber-300 px-2 py-0.5 align-middle text-xs font-black uppercase tracking-wide text-amber-300">Preview demo</span></h2><p className="mt-1 text-sm text-neutral-400">Demo only. Each opening shows a random Frogy of that pack rarity, never repeated in this session. No FP is burned and no NFT is minted.</p><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{TIERS.map((t,i)=><button key={t} onClick={()=>openPreview(i)} className="group text-center"><span className="frogy-float relative block" style={{animationDelay:`${i*0.35}s`}}><img alt={`${t} Frogy Pixel pack, 1 card`} src={`/packs/${t.toLowerCase()}.webp`} className="aspect-[448/694] w-full object-contain transition duration-300 group-hover:-translate-y-2 group-hover:rotate-1" style={{filter:`drop-shadow(0 18px 28px ${TIER_GLOW[i]}55)`}}/><span className="absolute right-2 top-2 rounded-full border bg-black/85 px-2.5 py-1 text-[11px] font-black tracking-widest text-white shadow-lg" style={{borderColor:TIER_GLOW[i]}}>1 CARD</span></span><span className="mt-2 block text-center leading-tight"><span className="block text-[15px] font-extrabold tracking-wide" style={{color:TIER_GLOW[i]}}>{t}</span><span className="mt-0.5 block text-[13px] font-semibold text-neutral-300">1 card · tap to open</span></span></button>)}</div></section>
      {!wallet
        ? <button className={`${btn} mt-6`} disabled={busy} onClick={connect}>Connect wallet on Sepolia</button>
        : <p className="mt-6">Wallet {wallet}<br />Test FP: <b>{fp ?? '…'}</b></p>}

      {wallet && <>
        <h2 className="mt-8 text-xl font-bold">Simulated quest</h2>
        <button className={`${btn} mt-2`} disabled={busy || questDone} onClick={() => act('quest')}>
          {questDone ? 'Daily quest claimed today' : 'Claim simulated daily quest +130 FP'}</button>

        <h2 className="mt-8 text-xl font-bold">Simulated matches</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {GAMES.map(g => [50, 100, 250].map(stake =>
            <button key={g + stake} className={btn} disabled={busy}
              onClick={() => act('match', { game: g, stake })}>{g} · {stake} FP</button>))}
        </div>

        <h2 className="mt-8 text-xl font-bold">Open a pack</h2>
        <p className="text-sm text-neutral-400">1 NFT per pack, guaranteed at least the pack
          rarity. Redeem is paused until the Sepolia contract is redeployed for single-NFT
          packs. Prices and odds are pending recalculation.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {TIERS.map((t, i) =>
            <button key={t} className={btn} disabled={busy || REDEEM_PAUSED} onClick={() => redeemAndClaim(i)}>
              {REDEEM_PAUSED ? `${t} pack · 1 NFT · redeploy pending` : busy ? 'Processing…' : `${t} pack · ${COSTS[i].toLocaleString('en-US')} test FP`}</button>)}
        </div>
      </>}

      {pack && stage!=='idle' && createPortal(<div role="dialog" aria-modal="true" aria-label={`${TIERS[packTier]} pack opening`} className="fixed inset-0 z-[100] flex h-[100dvh] items-center justify-center overflow-hidden bg-black/95 p-3 text-center text-neutral-100 backdrop-blur-none sm:p-6"><div className="max-h-full w-full max-w-5xl overflow-y-auto overscroll-contain px-1 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"><style>{`
@keyframes packFloat{0%,100%{transform:translate3d(0,0,0) rotate(-.5deg)}50%{transform:translate3d(0,-10px,0) rotate(.5deg)}}
@keyframes glowPulse{0%,100%{opacity:.45;transform:scale(.92)}50%{opacity:.9;transform:scale(1.05)}}
@keyframes tearTop{0%{transform:translate3d(0,0,0) rotate(0);opacity:1}22%{transform:translate3d(0,6px,0) scale(.985,1.01);opacity:1}100%{transform:translate3d(-14px,-46%,0) rotate(-7deg);opacity:0}}
@keyframes tearBottom{0%{transform:translate3d(0,0,0) rotate(0);opacity:1}22%{transform:translate3d(0,-4px,0) scale(1.01,.99);opacity:1}100%{transform:translate3d(16px,38%,0) rotate(5deg);opacity:0}}
@keyframes burst{0%{opacity:0;transform:scale(.35)}35%{opacity:1}100%{opacity:0;transform:scale(1.7)}}
@keyframes flipIn{0%{opacity:0;transform:perspective(900px) translate3d(0,56px,0) rotateY(92deg) scale(.82)}55%{opacity:1;transform:perspective(900px) translate3d(0,-8px,0) rotateY(-10deg) scale(1.03)}78%{transform:perspective(900px) translate3d(0,3px,0) rotateY(4deg) scale(.995)}100%{opacity:1;transform:perspective(900px) translate3d(0,0,0) rotateY(0) scale(1)}}
@keyframes shine{0%{transform:translateX(-130%) skewX(-18deg)}100%{transform:translateX(230%) skewX(-18deg)}}
.pack-anim{will-change:transform,opacity;transform:translateZ(0);backface-visibility:hidden}
@media (prefers-reduced-motion:reduce){.pack-anim{animation:none!important;transition:none!important}}
`}</style>
        <div className="mx-auto flex max-w-5xl items-start justify-between gap-3">
          <button type="button" onClick={() => closePack()} className="rounded-full border border-neutral-600 bg-neutral-900 px-4 py-2 text-sm font-bold">← Back</button>
          <div className="min-w-0 flex-1 px-1 pt-1">
            <h2 className="break-words text-2xl font-black leading-tight sm:text-3xl" style={{color:TIER_GLOW[packTier]}}>{TIERS[packTier]} Pack</h2>
            {isPreview && <p className="mx-auto mt-2 w-fit rounded-full border border-amber-300 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-300">Preview demo · no mint</p>}
          </div>
          <button type="button" aria-label="Close pack" onClick={() => closePack()} className="rounded-full border border-neutral-600 bg-neutral-900 px-4 py-2 text-sm font-bold">Close ×</button>
        </div>
        {(stage==='sealed' || stage==='tearing') && <div className="mx-auto mt-4 w-[max(170px,min(92vw,430px,calc((100dvh-205px)*448/694)))]">
          <button type="button" disabled={stage==='tearing'} onClick={tearOpen} className="pack-anim block w-full touch-manipulation transition-transform duration-150 ease-out active:scale-[.96] disabled:cursor-wait">
            <span className="pack-anim relative block aspect-[448/694] w-full" style={{animation: stage==='sealed' ? 'packFloat 3.2s ease-in-out infinite' : undefined}}>
              <span aria-hidden className="pack-anim absolute -inset-6 rounded-full" style={{background:`radial-gradient(circle, ${TIER_GLOW[packTier]}66 0%, transparent 65%)`,animation: stage==='tearing' ? 'burst .95s cubic-bezier(.16,1,.3,1) forwards' : 'glowPulse 2.4s ease-in-out infinite'}} />
              <span className="relative block h-full w-full" style={{filter:`drop-shadow(0 24px 42px ${TIER_GLOW[packTier]}55)`}}>
              {!packLoaded && <span className="absolute inset-0 grid animate-pulse place-items-center bg-neutral-900 text-sm font-black tracking-widest text-neutral-400">LOADING PACK…</span>}
              {stage==='sealed' ? <img alt={`${TIERS[packTier]} sealed pack, 1 card`} src={`/packs/${TIERS[packTier].toLowerCase()}.webp`} onLoad={()=>setPackLoaded(true)} className={`pack-anim absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${packLoaded ? 'opacity-100' : 'opacity-0'}`} /> : <img key={`open-${packTier}`} alt={`${TIERS[packTier]} pack tearing open`} src={`/packs/${TIERS[packTier].toLowerCase()}-open.webp`} className="pack-anim absolute inset-0 h-full w-full object-contain" />}
              {stage==='sealed' && <img aria-hidden alt="" src={`/packs/${TIERS[packTier].toLowerCase()}-open.webp`} className="hidden" />}
              {stage==='sealed'&&<span aria-hidden className="pack-anim pointer-events-none absolute inset-y-0 w-1/3 bg-white/15 blur-md" style={{animation:'shine 2.8s ease-in-out infinite',WebkitMaskImage:`url(/packs/${TIERS[packTier].toLowerCase()}.webp)`,maskImage:`url(/packs/${TIERS[packTier].toLowerCase()}.webp)`,WebkitMaskSize:'100% 100%',maskSize:'100% 100%'}} />}
              </span>
            </span>
            <span className="mt-3 block font-black" style={{color:TIER_GLOW[packTier]}}>{stage==='sealed' ? 'TAP TO TEAR OPEN' : 'OPENING…'}</span>
          </button>
        </div>}
        <div className={`mx-auto mt-4 grid w-[max(200px,min(92vw,384px,calc(100dvh-235px)))] grid-cols-1 gap-3 ${stage==='revealing'?'':'hidden'}`}>
          {pack.tokenIds.map((id, i) => (
            <figure key={id} className="pack-anim bg-transparent p-0 text-center" style={{animation:'flipIn .8s cubic-bezier(.16,1,.3,1) both',display:stage==='revealing'?'block':'none'}}>
              <span className="relative block aspect-square w-full overflow-hidden rounded-2xl bg-transparent">
                {!loadedIds[id] && <span className="absolute inset-0 grid animate-pulse place-items-center px-2 text-xs font-bold text-neutral-400">Loading #{id}…</span>}
                <img alt={`Frogy Pixel #${id}`} loading="eager" decoding="async" onLoad={()=>setLoadedIds(r=>({...r,[id]:true}))}
                  className={`relative aspect-square w-full object-cover [image-rendering:pixelated] transition-opacity duration-300 ${loadedIds[id] ? 'opacity-100' : 'opacity-0'}`}
                  onError={() => setImgRetry(r => ({ ...r, [id]: (r[id] || 0) + 1 }))}
                  src={`https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/${id}.gif${imgRetry[id] ? `?retry=${imgRetry[id]}` : ''}`} />
              </span>
              <figcaption className="mt-3 text-base font-bold text-neutral-100">#{id} · {pack.rarities[i]}<br />
                <a className="text-sm font-normal text-neutral-400" href={`https://sepolia.etherscan.io/nft/${CONTRACT}/${id}`}>Etherscan</a>
              </figcaption>
            </figure>))}
        </div>
      {shown>=1&&<button type="button" className="mt-6 rounded-full px-6 py-2.5 font-bold" style={{backgroundColor:'#ffffff',color:'#000000'}} onClick={()=>closePack()}>{isPreview ? 'Close preview' : 'Collect NFT'}</button>}</div></div>, document.body)}

      <div className="mt-8 space-y-1 text-sm text-neutral-300">
        {log.map((l, i) => <p key={i}>{l}</p>)}
      </div>
    </main>
  )
}
