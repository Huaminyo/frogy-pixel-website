'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { AgentsRegistry } from '@/components/agents-registry'
import { CollectionExplorer } from '@/components/collection-explorer'
import { GameDashboard } from '@/components/game-dashboard'
import { RulesAndAllocations } from '@/components/economy-sections'
import { SiteHeader } from '@/components/site-header'
import { WHITELIST_STATS_KEY } from '@/components/wallet-session-provider'
import { WhitelistConsole } from '@/components/whitelist-console'
import { divisions } from '@/lib/games'
import { COLLECTION_INDEX_TOTAL } from '@/lib/frogy-collection'
import { WHITELIST_ALLOCATIONS } from '@/lib/whitelist'

type Stats = {
  whitelistApplications: number
  referralSignups: number
  agentsRegistered: number
}

async function fetchStats(url: string): Promise<Stats> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Stats unavailable')
  return response.json()
}

function Hero() {
  const { data, error } = useSWR<Stats>(WHITELIST_STATS_KEY, fetchStats, { refreshInterval: 15000 })
  const applications = typeof data?.whitelistApplications === 'number' ? data.whitelistApplications.toLocaleString('en-US') : error ? '—' : '…'

  return (
    <section className="hero-chapter" id="arena" aria-labelledby="hero-title">
      <div className="hero-scrim" />
      <div className="hero-left-rail"><span>FP / 001</span><span>COLLECTION 10,000</span><span>WHITELIST OPEN</span></div>
      <div className="hero-copy">
        <p className="eyebrow"><span className="signal-dot" /> FROGY PIXEL / OFFICIAL COLLECTION &amp; WHITELIST</p>
        <h1 id="hero-title">10,000 INDEXED<br />FROGY PIXELS.</h1>
        <p className="hero-supporting">The collection is open to everyone. No wallet. No gate.</p>
        <p className="hero-manifesto">Three games are coming soon. <strong>Whitelist is open.</strong></p>
        <p className="hero-description">Apply in under 30 seconds with your email, X username, and EVM wallet address. No wallet connection and no signature needed to apply.</p>
        <div className="hero-actions">
          <a className="lime-button" href="#whitelist">APPLY FOR WHITELIST <span aria-hidden="true">↗</span></a>
          <a className="hero-secondary" href="#collection">BROWSE COLLECTION <span aria-hidden="true">↓</span></a>
        </div>
      </div>
      <div className="hero-bottomline">
        <span>FROGY PIXEL / GENESIS COLLECTION</span>
        <span>WHITELIST APPLICATIONS <b className="mono">{applications}</b></span>
      </div>
    </section>
  )
}

function ProofStrip() {
  const { data, error } = useSWR<Stats>(WHITELIST_STATS_KEY, fetchStats, { refreshInterval: 15000 })
  const fallback = error ? '—' : '…'
  const applications = typeof data?.whitelistApplications === 'number' ? data.whitelistApplications.toLocaleString('en-US') : fallback
  const referrals = typeof data?.referralSignups === 'number' ? data.referralSignups.toLocaleString('en-US') : fallback
  const agents = typeof data?.agentsRegistered === 'number' ? data.agentsRegistered.toLocaleString('en-US') : fallback

  return (
    <div className="proof-strip" aria-label="Live site facts">
      <div><span>01 / OFFICIAL INDEX</span><strong className="mono">{COLLECTION_INDEX_TOTAL.toLocaleString('en-US')}</strong><small>ARTWORK RECORDS</small></div>
      <div className="proof-feed"><span>02 / WHITELIST APPLICATIONS</span><strong>{applications}</strong><small>OF {WHITELIST_ALLOCATIONS.game.toLocaleString('en-US')} GAME SLOTS</small></div>
      <div><span>03 / GAMES</span><strong className="mono">{String(divisions.length).padStart(2, '0')}</strong><small>ALL COMING SOON</small></div>
      <div><span>04 / AI AGENTS</span><strong className="mono">{agents} / {WHITELIST_ALLOCATIONS.agents}</strong><small>REGISTERED / 600 SLOTS · {referrals} REFERRAL SIGNUPS</small></div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <a className="wordmark footer-wordmark" href="#top"><span className="wordmark-mark" aria-hidden="true">F</span><span>FROGY PIXEL</span></a>
      <span className="footer-statement">10,000 FROGY PIXEL GIFS / 3 GAMES COMING SOON / WHITELIST 8,150 GAME SLOTS</span>
      <a className="back-top" href="#top">BACK TO TOP ↑</a>
      <nav className="footer-links" aria-label="Official links">
        <a href="https://x.com/frogypixel" target="_blank" rel="noopener noreferrer">X @frogypixel</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </nav>
      <p className="footer-security-note">Never share your seed phrase. Signing is free and moves no funds. No approval or transaction is requested. A whitelist slot is not an NFT allocation.</p>
    </footer>
  )
}

export default function FrogHub() {
  useEffect(() => {
    const ids = ['top', 'whitelist', 'divisions', 'packs', 'collection', 'agents', 'rules']
    let userScrolled = false
    const markScrolled = () => { userScrolled = true }
    window.addEventListener('wheel', markScrolled, { passive: true })
    window.addEventListener('touchmove', markScrolled, { passive: true })
    const scrollToHash = () => {
      const hash = window.location.hash.slice(1)
      if (ids.includes(hash)) document.getElementById(hash)?.scrollIntoView({ block: 'start' })
    }
    // Direct links to lower sections (#agents, #rules) must survive async
    // content (collection index, stats) expanding the page after first paint.
    scrollToHash()
    const timers = [100, 400, 1000, 2000].map((ms) =>
      window.setTimeout(() => { if (!userScrolled) scrollToHash() }, ms))
    window.addEventListener('hashchange', scrollToHash)
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && userScrolled) history.replaceState(null, '', `#${e.target.id}`)
      }
    }, { rootMargin: '-40% 0px -55% 0px' })
    ids.forEach((id) => { const el = document.getElementById(id); if (el) observer.observe(el) })
    return () => {
      timers.forEach(clearTimeout)
      window.removeEventListener('hashchange', scrollToHash)
      window.removeEventListener('wheel', markScrolled)
      window.removeEventListener('touchmove', markScrolled)
      observer.disconnect()
    }
  }, [])
  return (
    <>
      <SiteHeader />
      <main id="top">
        <Hero />
        <div className="content-wrap">
          <ProofStrip />
          <WhitelistConsole />
          <GameDashboard />
          <CollectionExplorer />
          <AgentsRegistry />
          <RulesAndAllocations />
          <Footer />
        </div>
      </main>
    </>
  )
}
