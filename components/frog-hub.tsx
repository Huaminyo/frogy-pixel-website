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
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="hero-scrim" />
      <div className="hero-copy">
        <p className="eyebrow"><span className="signal-dot" /> FROGY PIXEL / OFFICIAL COLLECTION &amp; WHITELIST</p>
        <h1 id="hero-title">10,000 INDEXED<br />FROGY PIXELS.</h1>
        <p className="hero-supporting">The collection is open to everyone. No wallet. No gate.</p>
        <p className="hero-manifesto">Three games are open. <strong>Play now.</strong></p>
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

function Footer() {
  return (
    <footer className="site-footer">
      <a className="wordmark footer-wordmark" href="#top"><span className="wordmark-mark" aria-hidden="true">F</span><span>FROGY PIXEL</span></a>
      <a className="back-top" href="#top">BACK TO TOP ↑</a>
      <nav className="footer-links" aria-label="Official links">
        <a href="https://x.com/frogypixel" target="_blank" rel="noopener noreferrer">X @frogypixel</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </nav>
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
