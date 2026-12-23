'use client'
// Frogy Pixel Sepolia staging. Test FP, simulated quest/match, real testnet mint.
// No real funds, no seed phrase, never enter a private key here.
import { useCallback, useRef, useState } from 'react'

const CONTRACT = process.env.NEXT_PUBLIC_TESTNET_CONTRACT ||
  '0x11fb19f6fA8602f9ADAffC3C6E50Bae626Aa6d0d'
const TIERS = ['Common', 'Rare', 'Epic', 'Legendary']
const COSTS = [1000, 2500, 6000, 15000] // staging test FP only, not final prices
const GAMES = ['Trading', 'Aim Trainer', 'Kart Arena']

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
      setPack({ tokenIds: v.tokenIds, rarities: v.rarities }); setPackTier(tier); setStage('sealed'); setShown(0)
    } catch { say('Claim cancelled or failed in wallet. Voucher stays valid until expiry.') }
    const state = await api('state'); if (!state.error) setFp(state.fp)
    busyRef.current = false
    setBusy(false)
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
        <p>Packs hold 5 NFTs. First slot guaranteed at least the pack rarity. Staging test FP
          costs: Common 1,000, Rare 2,500, Epic 6,000, Legendary 15,000. Redeeming a
          pack burns that test FP once, before the wallet claim. Claim fee is
          0.001 Sepolia ETH plus gas. Test FP has no value and cannot be withdrawn.</p>
        <p>Example reveal: token 11 metadata and GIF are public at{' '}
          <a className="text-lime-400 underline" href="https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-website@main/public/testnet-metadata/11.json">metadata JSON</a>.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="Frogy Pixel #11 example" className="mt-2 aspect-square w-32 object-contain"
          src="https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/11.gif" />
      </section>

      <section className="mt-8"><h2 className="text-xl font-bold">Pack preview</h2><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{TIERS.map((t,i)=><button key={t} onClick={()=>{setPackTier(i);setPack({tokenIds:[11,13,14,15,17],rarities:['Rare','Common','Common','Common','Common']});setStage('sealed');setShown(0)}} className="group"><img alt={`${t} Frogy Pixel pack`} src={`/packs/${t.toLowerCase()}.webp`} className="aspect-[4/7] w-full rounded-xl object-cover shadow-[0_0_35px_rgba(163,230,53,.25)] transition duration-300 group-hover:-translate-y-2 group-hover:rotate-1"/><span className="mt-1 block text-sm font-bold">{t} · tap to open</span></button>)}</div></section>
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
        <p className="text-sm text-neutral-400">5 NFTs per pack. First slot guaranteed at least
          the pack rarity. Claim fee 0.001 Sepolia ETH. Test FP costs are staging values.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {TIERS.map((t, i) =>
            <button key={t} className={btn} disabled={busy} onClick={() => redeemAndClaim(i)}>
              {busy ? 'Processing…' : `${t} pack · ${COSTS[i].toLocaleString('en-US')} test FP`}</button>)}
        </div>
      </>}

      {pack && stage!=='idle' && <div className="fixed inset-0 z-50 overflow-y-auto bg-black/95 p-4 text-center"><style>{`@keyframes tear{0%{transform:scale(1) rotate(0)}35%{transform:scale(1.04) rotate(-2deg)}70%{clip-path:inset(0 0 45% 0);transform:translateY(-35px) rotate(4deg);opacity:1}100%{clip-path:inset(0 0 100% 0);transform:translateY(-90px) rotate(8deg);opacity:0}}@keyframes pop{from{opacity:0;transform:translateY(50px) scale(.7) rotateY(90deg)}to{opacity:1;transform:none}}@keyframes glow{0%,100%{filter:drop-shadow(0 0 18px #a3e635)}50%{filter:drop-shadow(0 0 55px #facc15)}}`}</style>
        <h2 className="text-2xl font-black">{TIERS[packTier]} Pack</h2>{stage==='sealed'&&<button onClick={()=>{setStage('tearing');setTimeout(()=>{setStage('revealing');let n=0;const iv=setInterval(()=>{n++;setShown(n);if(n>=5)clearInterval(iv)},450)},1100)}} className="mx-auto mt-4 block"><img alt="Sealed pack" src={`/packs/${TIERS[packTier].toLowerCase()}.webp`} className="mx-auto aspect-[4/7] max-h-[68vh] rounded-2xl object-cover" style={{animation:'glow 1.6s infinite'}}/><span className="mt-3 block font-black text-lime-300">TAP TO TEAR OPEN</span></button>}{stage==='tearing'&&<img alt="Tearing pack" src={`/packs/${TIERS[packTier].toLowerCase()}.webp`} className="mx-auto mt-4 aspect-[4/7] max-h-[68vh] rounded-2xl object-cover" style={{animation:'tear 1.1s forwards'}}/>}
        <div className={`mx-auto mt-6 grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-5 ${stage==='revealing'?'':'hidden'}`}>
          {pack.tokenIds.map((id, i) => (
            <figure key={id} className="rounded-xl border border-lime-400/50 bg-neutral-900 p-2 text-center shadow-[0_0_30px_rgba(163,230,53,.35)]" style={{animation:'pop .55s both',display:i<shown?'block':'none'}}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="relative block aspect-square w-full bg-neutral-900">
                <span className="absolute inset-0 grid place-items-center text-xs text-neutral-500">Loading #{id}…</span>
                <img alt={`Frogy Pixel #${id}`} loading="eager" decoding="async"
                  className="relative aspect-square w-full object-contain"
                  onError={() => setImgRetry(r => ({ ...r, [id]: (r[id] || 0) + 1 }))}
                  src={`https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images/${id}.gif${imgRetry[id] ? `?retry=${imgRetry[id]}` : ''}`} />
              </span>
              <figcaption className="mt-1 text-sm">#{id} · {pack.rarities[i]}<br />
                <a className="text-lime-400 underline"
                  href={`https://sepolia.etherscan.io/nft/${CONTRACT}/${id}`}>Etherscan</a>
              </figcaption>
            </figure>))}
        </div>
      {shown>=5&&<button className={`${btn} mt-6`} onClick={()=>setStage('idle')}>Collect all 5</button>}</div>}

      <div className="mt-8 space-y-1 text-sm text-neutral-300">
        {log.map((l, i) => <p key={i}>{l}</p>)}
      </div>
    </main>
  )
}
