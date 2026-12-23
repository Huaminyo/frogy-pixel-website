'use client'
// Frogy Pixel Sepolia staging. Test FP, simulated quest/match, real testnet mint.
// No real funds, no seed phrase, never enter a private key here.
import { useCallback, useEffect, useRef, useState } from 'react'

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
    window.addEventListener('keydown', onKey)
    window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [stage, closePack])

  function openPreview(i: number) {
    setPackTier(i); setIsPreview(true); setPackLoaded(false); setLoadedIds({})
    setPack({ tokenIds: [[3417], [4493], [2744], [5030]][i], rarities: [TIERS[i]] })
    setStage('sealed'); setShown(0)
  }

  function tearOpen() {
    setStage('tearing')
    timersRef.current.push(setTimeout(() => {
      setStage('revealing')
      timersRef.current.push(setTimeout(() => setShown(1), 450))
    }, 1100))
  }

  const btn = 'rounded bg-lime-400 px-4 py-2 font-bold text-black disabled:opacity-40'
  return (
    <main className="mx-auto max-w-3xl bg-neutral-950 p-6 text-neutral-100">
      <h1 className="text-3xl font-black">Frogy Pixel Testnet</h1>
      <p className="mt-2 text-neutral-400">Sepolia staging. Test FP only. Quest and match are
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
          below is a demo only. Claim fee was 0.001 Sepolia ETH plus gas in staging.
          Test FP has no value and cannot be withdrawn.</p>
        <p>Example reveal: token 11 metadata and GIF are public at{' '}
          <a className="text-lime-400 underline" href="https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-website@main/public/testnet-metadata/11.json">metadata JSON</a>.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="Frogy Pixel #11 example" className="mt-2 aspect-square w-32 object-contain"
          src="https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/11.gif" />
      </section>

      <section className="mt-8"><h2 className="text-xl font-bold">Pack preview <span className="ml-1 rounded-full border border-amber-300 px-2 py-0.5 align-middle text-xs font-black uppercase tracking-wide text-amber-300">Preview demo</span></h2><p className="mt-1 text-sm text-neutral-400">Demo only. No FP is burned and no NFT is minted.</p><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{TIERS.map((t,i)=><button key={t} onClick={()=>openPreview(i)} className="group text-left"><span className="relative block overflow-hidden rounded-xl bg-neutral-900" style={{boxShadow:`0 0 35px ${TIER_GLOW[i]}55`}}><img alt={`${t} Frogy Pixel pack, 1 card`} src={`/packs/${t.toLowerCase()}.webp`} className="aspect-[4/7] w-full object-cover transition duration-300 group-hover:-translate-y-2 group-hover:rotate-1"/><span className="absolute bottom-[15%] left-1/2 w-[52%] -translate-x-1/2 rounded border bg-black px-1 py-1 text-center text-[11px] font-black leading-tight sm:text-xs" style={{borderColor:TIER_GLOW[i],color:TIER_GLOW[i]}}>1 CARD<span className="block text-[8px] font-bold text-white">PER PACK</span></span><span className="absolute bottom-[4.6%] left-[6%] bg-black px-1 text-[7px] font-bold text-neutral-300">1 CARD · © FROGY PIXEL</span></span><span className="mt-1 block text-sm font-bold">{t} · tap to open</span></button>)}</div></section>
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

      {pack && stage!=='idle' && <div role="dialog" aria-modal="true" aria-label={`${TIERS[packTier]} pack opening`} className="fixed inset-0 z-50 overflow-y-auto bg-black p-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))] text-center text-neutral-100 backdrop-blur-none"><style>{`@keyframes tear{0%{transform:scale(1) rotate(0)}35%{transform:scale(1.04) rotate(-2deg)}70%{clip-path:inset(0 0 45% 0);transform:translateY(-35px) rotate(4deg);opacity:1}100%{clip-path:inset(0 0 100% 0);transform:translateY(-90px) rotate(8deg);opacity:0}}@keyframes pop{from{opacity:0;transform:translateY(50px) scale(.7) rotateY(90deg)}to{opacity:1;transform:none}}@keyframes packGlow{0%,100%{filter:drop-shadow(0 0 18px var(--pack-glow))}50%{filter:drop-shadow(0 0 55px var(--pack-glow))}}`}</style>
        <div className="mx-auto flex max-w-5xl items-start justify-between gap-3">
          <button type="button" onClick={() => closePack()} className="rounded-full border border-neutral-600 bg-neutral-900 px-4 py-2 text-sm font-bold">← Back</button>
          <div className="min-w-0 flex-1 px-1 pt-1">
            <h2 className="break-words text-2xl font-black leading-tight sm:text-3xl" style={{color:TIER_GLOW[packTier]}}>{TIERS[packTier]} Pack</h2>
            {isPreview && <p className="mx-auto mt-2 w-fit rounded-full border border-amber-300 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-300">Preview demo · no mint</p>}
          </div>
          <button type="button" aria-label="Close pack" onClick={() => closePack()} className="rounded-full border border-neutral-600 bg-neutral-900 px-4 py-2 text-sm font-bold">Close ×</button>
        </div>
        {(stage==='sealed' || stage==='tearing') && <div className="mx-auto mt-4 w-[min(92vw,calc(68vh*4/7))]">
          <button type="button" disabled={stage==='tearing'} onClick={tearOpen} className="block w-full disabled:cursor-wait">
            <span className="relative block aspect-[4/7] w-full overflow-hidden rounded-2xl border bg-neutral-900" style={{borderColor:TIER_GLOW[packTier], ['--pack-glow']: TIER_GLOW[packTier], animation: stage==='sealed' ? 'packGlow 1.6s infinite' : undefined} as import('react').CSSProperties}>
              {!packLoaded && <span className="absolute inset-0 grid animate-pulse place-items-center bg-neutral-900 text-sm font-black tracking-widest text-neutral-400">LOADING PACK…</span>}
              <img alt={`${TIERS[packTier]} sealed pack, 1 card`} src={`/packs/${TIERS[packTier].toLowerCase()}.webp`} onLoad={()=>setPackLoaded(true)} className={`h-full w-full object-cover transition-opacity duration-300 ${packLoaded ? 'opacity-100' : 'opacity-0'}`} style={{animation: stage==='tearing' ? 'tear 1.1s forwards' : undefined}} />
              <span className="absolute bottom-[15%] left-1/2 w-[52%] -translate-x-1/2 rounded border-2 bg-black px-2 py-1.5 text-center text-base font-black leading-tight sm:text-xl" style={{borderColor:TIER_GLOW[packTier],color:TIER_GLOW[packTier]}}>1 CARD<span className="block text-[10px] font-bold tracking-widest text-white">PER PACK</span></span>
              <span className="absolute bottom-[4.6%] left-[6%] bg-black px-1 text-[8px] font-bold text-neutral-300 sm:text-[10px]">1 CARD · © FROGY PIXEL</span>
            </span>
            <span className="mt-3 block font-black" style={{color:TIER_GLOW[packTier]}}>{stage==='sealed' ? 'TAP TO TEAR OPEN' : 'OPENING…'}</span>
          </button>
        </div>}
        <div className={`mx-auto mt-6 grid max-w-sm grid-cols-1 gap-3 ${stage==='revealing'?'':'hidden'}`}>
          {pack.tokenIds.map((id, i) => (
            <figure key={id} className="rounded-xl border bg-neutral-900 p-2 text-center" style={{animation:'pop .55s both',display:i<shown?'block':'none',borderColor:TIER_GLOW[packTier],boxShadow:`0 0 30px ${TIER_GLOW[packTier]}55`}}>
              <span className="relative block aspect-square w-full overflow-hidden rounded-lg border border-dashed border-neutral-700 bg-neutral-950">
                {!loadedIds[id] && <span className="absolute inset-0 grid animate-pulse place-items-center px-2 text-xs font-bold text-neutral-400">Loading #{id}…</span>}
                <img alt={`Frogy Pixel #${id}`} loading="eager" decoding="async" onLoad={()=>setLoadedIds(r=>({...r,[id]:true}))}
                  className={`relative aspect-square w-full object-contain transition-opacity duration-300 ${loadedIds[id] ? 'opacity-100' : 'opacity-0'}`}
                  onError={() => setImgRetry(r => ({ ...r, [id]: (r[id] || 0) + 1 }))}
                  src={`https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/${id}.gif${imgRetry[id] ? `?retry=${imgRetry[id]}` : ''}`} />
              </span>
              <figcaption className="mt-1 text-sm">#{id} · {pack.rarities[i]}<br />
                <a className="text-lime-400 underline" href={`https://sepolia.etherscan.io/nft/${CONTRACT}/${id}`}>Etherscan</a>
              </figcaption>
            </figure>))}
        </div>
      {shown>=1&&<button className={`${btn} mt-6`} onClick={()=>closePack()}>{isPreview ? 'Close preview' : 'Collect NFT'}</button>}</div>}

      <div className="mt-8 space-y-1 text-sm text-neutral-300">
        {log.map((l, i) => <p key={i}>{l}</p>)}
      </div>
    </main>
  )
}
