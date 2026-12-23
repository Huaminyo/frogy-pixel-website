import type { CSSProperties } from 'react'
import { divisionCardArt, divisions, GAME_MODES } from '@/lib/games'

const packTiers = [
  { name: 'Common', color: 'var(--rarity-common)' },
  { name: 'Rare', color: 'var(--rarity-rare)' },
  { name: 'Epic', color: 'var(--rarity-epic)' },
  { name: 'Legendary', color: 'var(--rarity-legendary)' },
]

export function GameDashboard() {
  return (
    <section id="divisions" className="chapter division-console" aria-labelledby="divisions-title">
      <div className="chapter-rail"><span>03 / GAMES</span><span>COMING SOON</span></div>
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">3 GAMES / ALL COMING SOON</p>
            <h2 id="divisions-title">Three games. <span>Coming soon.</span></h2>
            <p className="section-intro">Every game is coming soon. Each will launch with Single (1v1), Arena, and Tournament modes. No scores, rankings, or results are recorded until launch.</p>
          </div>
          <span className="stamp-chip">3 / COMING SOON</span>
        </div>

        <div className="division-grid" aria-label="Games coming soon">
          {divisions.map((item, index) => (
            <article className="division-card" data-category={item.id} key={item.id} style={{ '--division': item.tint } as CSSProperties}>
              <div className="division-card-art">
                <img src={divisionCardArt[item.id]} alt={`${item.name} game artwork`} loading="lazy" decoding="async" />
                <span className="division-card-index">GAME / {String(index + 1).padStart(2, '0')}</span>
                <span className="division-card-supply mono">COMING SOON</span>
              </div>
              <div className="division-card-copy">
                <h3>{item.name}</h3>
                <p className="division-card-pov">{item.tagline}</p>
                <p className="division-card-description">{item.description}</p>
                <ul className="division-modes" aria-label={`${item.name} modes`}>
                  {GAME_MODES.map((mode) => (
                    <li key={mode}>
                      <span className="division-mode-name">{mode}</span>
                      <span className="division-mode-status">COMING SOON</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>

        <div className="economy-brief" id="packs" aria-labelledby="economy-title">
          <div className="economy-brief-copy">
            <p className="eyebrow">MATCH ECONOMY / PACKS</p>
            <h3 id="economy-title">Stake points. Win points. Redeem packs.</h3>
            <p>Matches stake points. Winners earn points. Points are redeemed for packs in four tiers. Each pack holds 1 NFT, guaranteed at least the pack rarity.</p>
            <p className="economy-fine">Packs come from match points. They are not bought and not a free mint. A claim fee applies only at claim. Prices, odds, stock, and fee amounts are being recalculated for single-NFT packs and are pending review.</p>
            <p className="economy-tagline">Not bought. Won.</p>
          </div>
          <ul className="pack-tier-list" aria-label="Pack tiers">
            {packTiers.map((tier, index) => (
              <li key={tier.name} style={{ '--tier-color': tier.color } as CSSProperties}>
                <span className="pack-tier-index">{String(index + 1).padStart(2, '0')}</span>
                <img className="pack-tier-art" src={`/packs/${tier.name.toLowerCase()}.webp`} alt={`${tier.name} Frogy Pixel pack, 1 card`} loading="lazy" decoding="async" />
                <strong>{tier.name}</strong>
                <small>1 NFT · redeem with points</small>
              </li>
            ))}
          </ul>
        </div>

        <div className="dashboard-note">
          <p>Whitelist slots reserve entry to one game when it goes live. No game is playable today.</p>
          <a className="hero-secondary" href="#whitelist">APPLY FOR WHITELIST <span aria-hidden="true">↑</span></a>
        </div>
      </div>
    </section>
  )
}
