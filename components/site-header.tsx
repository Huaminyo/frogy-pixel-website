'use client'

import { useState } from 'react'
import { ArcadeMusicToggle } from '@/components/arcade-music'
import { shortenAddress, useWalletSession } from '@/components/wallet-session-provider'

const links = [
  ['Whitelist', '#whitelist'],
  ['Games', '#divisions'],
  ['Collection', '#collection'],
  ['Agents', '#agents'],
  ['Rules', '#rules'],
]

const tickerItems = [
  'COLLECTION 10,000 INDEXED GIFS',
  '3 GAMES COMING SOON: TRADING, AIM TRAINER, KART ARENA',
  'WHITELIST OPEN TO EVERYONE',
  'AI AGENT REGISTRY 600 SLOTS',
  'X @FROGYPIXEL',
]

const statusLabels: Record<string, string> = {
  pending_review: 'PENDING REVIEW',
  approved: 'APPROVED',
  rejected: 'REJECTED',
}

export function TickerTape() {
  const ticker = [...tickerItems, ...tickerItems]
  return (
    <div className="ticker-tape" aria-label="Frogy Pixel site index">
      <div className="ticker-label"><span className="signal-dot" /> SITE INDEX</div>
      <div className="ticker-window">
        <div className="ticker-run" aria-hidden="true">
          {ticker.map((item, index) => (
            <span className="ticker-item" key={`${item}-${index}`}>
              {item}<span className="ticker-separator">/</span>
            </span>
          ))}
        </div>
        <span className="sr-only">{tickerItems.join('. ')}</span>
      </div>
      <span className="feed-status">OFFICIAL</span>
    </div>
  )
}

export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const { session, walletAddress, disconnect, sessionBusy } = useWalletSession()
  const displayAddress = session?.walletAddress ?? walletAddress

  return (
    <header className="site-header">
      <TickerTape />
      <div className="nav-shell">
        <a className="wordmark" href="#top" aria-label="Frogy Pixel home">
          <span className="wordmark-mark" aria-hidden="true">F</span>
          <span>FROGY PIXEL</span>
        </a>
        <button
          className="mobile-menu-trigger"
          type="button"
          aria-expanded={open}
          aria-controls="primary-nav"
          onClick={() => setOpen(!open)}
        >
          <span>{open ? 'CLOSE' : 'MENU'}</span>
          <span aria-hidden="true" className="menu-mark">{open ? '×' : '+'}</span>
        </button>
        <nav id="primary-nav" className={`primary-nav${open ? ' is-open' : ''}`} aria-label="Primary">
          {links.map(([label, href], index) => (
            <a href={href} key={href} onClick={() => setOpen(false)}>
              <span className="nav-index">0{index + 1}</span>{label}
            </a>
          ))}
          <a className="nav-enter" href="#whitelist" onClick={() => setOpen(false)}>APPLY NOW <span aria-hidden="true">↗</span></a>
        </nav>
        <div className="header-actions">
          <ArcadeMusicToggle />
          {displayAddress ? (
            <div className="header-wallet">
              <span title={displayAddress}>{shortenAddress(displayAddress)}</span>
              {session ? <span className="header-wallet-status">{statusLabels[session.status] ?? session.status}</span> : null}
              <button type="button" onClick={() => void disconnect()} disabled={sessionBusy}>
                {sessionBusy ? '…' : 'DISCONNECT'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  )
}
