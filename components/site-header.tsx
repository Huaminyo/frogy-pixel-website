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

const statusLabels: Record<string, string> = {
  pending_review: 'IN REVIEW',
  approved: 'APPROVED',
  rejected: 'REJECTED',
}

export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const { session, walletAddress, disconnect, sessionBusy } = useWalletSession()
  const displayAddress = session?.walletAddress ?? walletAddress

  return (
    <header className="site-header">
      <div className="ticker-tape" aria-label="Frogy Pixel">
        <div className="ticker-window" aria-hidden="true">
          <div className="ticker-run">
            {[0, 1].map((half) => (
              <span className="ticker-half" key={half}>
                {Array.from({ length: 12 }, (_, index) => (
                  <span className="ticker-item" key={index}>FROGY PIXEL</span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </div>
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
          {links.map(([label, href]) => (
            <a href={href} key={href} onClick={() => setOpen(false)}>
              {label}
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
