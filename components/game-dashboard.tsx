import type { CSSProperties } from 'react'
import { divisionCardArt, divisions, GAME_MODES } from '@/lib/games'
import { PackPreview } from '@/components/pack-preview'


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
          <PackPreview />
        </div>

        <div className="mechanics" aria-labelledby="mechanics-title">
          <div className="mechanics-head">
            <p className="eyebrow">HOW IT WORKS</p>
            <h3 id="mechanics-title">Play. Earn FP. Open packs.</h3>
            <p>FP means Frog Points. FP cannot be transferred or withdrawn. FP is used for match stakes and pack redemption.</p>
          </div>
          <ol className="mechanics-flow">
            <li><span>01</span><strong>Apply</strong><p>Submit email, X username, EVM wallet, and one game. No wallet connection is needed to apply.</p></li>
            <li><span>02</span><strong>Sign in</strong><p>Connect and sign with the registered wallet when games open. The session is saved.</p></li>
            <li><span>03</span><strong>Do quests</strong><p>Daily quests pay up to 130 FP. Weekly quests pay up to 500 FP. A weekly streak adds 40 FP.</p></li>
            <li><span>04</span><strong>Stake matches</strong><p>Arena stakes are 50, 100, or 250 FP. Tournament entry is 250 FP. Winners earn FP from the pool.</p></li>
            <li><span>05</span><strong>Redeem a pack</strong><p>FP is burned once when a pack is redeemed. Each pack holds 1 NFT and guarantees at least the pack rarity.</p></li>
            <li><span>06</span><strong>Claim and reveal</strong><p>Pay the claim fee and network gas only at claim. The pack opens and reveals 1 NFT to your wallet.</p></li>
          </ol>
          <div className="mechanics-grid">
            <article><span>QUEST FP</span><h4>130 FP daily</h4><p>Check in, play matches, win, and rotate games. Social quests pay 100 FP once. Referrals pay up to 200 FP per active player, capped at 1,000 FP weekly after a 7 day wait.</p></article>
            <article><span>MATCH FP</span><h4>Winners take the pool</h4><p>1v1 matches use a 5% rake. Arena and tournament matches use a 10% rake. Private matches have no stake.</p></article>
            <article><span>PACKS</span><h4>1 NFT per pack</h4><p>Common, Rare, Epic, and Legendary packs each reveal 1 NFT. The result is guaranteed at least the pack rarity. Pack FP prices and odds are pending final review for single NFT packs. Mythic release is pending final decision and Mythic is not sold as a pack tier.</p></article>
            <article><span>CLAIM FEE</span><h4>Fee only at claim</h4><p>Quests and matches do not charge a claim fee. Redeeming burns FP. Claiming pays the claim fee plus network gas. The mainnet fee amount is pending final review.</p></article>
            <article><span>UNIQUE TOKENS</span><h4>No duplicate Frogy</h4><p>Every token ID from 1 to 10,000 can be minted once. Once a token is claimed, it is locked out of every future pack.</p></article>
            <article><span>YOUR FLOW</span><h4>Whitelist to wallet</h4><p>Apply, sign in, quest, stake, redeem, claim, reveal. Your NFT then sits in your wallet and can be traded on OpenSea.</p></article>
          </div>
        </div>

        <div className="dashboard-note">
          <p>Whitelist slots reserve entry to one game when it goes live. No game is playable today.</p>
          <a className="hero-secondary" href="#whitelist">APPLY FOR WHITELIST <span aria-hidden="true">↑</span></a>
        </div>
      </div>
    </section>
  )
}
