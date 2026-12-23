import type { CSSProperties } from 'react'
import { divisions, GAME_MODES } from '@/lib/games'
import { GameIcon, type GameIconId } from '@/components/game-icon'
import { PackPreview } from '@/components/pack-preview'


export function GameDashboard() {
  return (
    <section id="divisions" className="chapter division-console" aria-labelledby="divisions-title">
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <h2 id="divisions-title">Games</h2>
            <p className="section-intro">Single (1v1), Arena, and Tournament modes.</p>
          </div>
        </div>

        <div className="division-grid" aria-label="Playable games">
          {divisions.map((item) => (
            <article className="division-card" data-category={item.id} key={item.id} style={{ '--division': item.tint } as CSSProperties}>
              <div className="division-card-art">
                <GameIcon id={item.id as GameIconId} />
              </div>
              <div className="division-card-copy">
                <h3>{item.name}</h3>
                <p className="division-card-description">{item.description}</p>
                <p><a className="lime-button" href={`/play/${item.id === 'trading-sim' ? 'trading' : item.id === 'aim-trainer' ? 'aim' : 'kart'}`}>PLAY NOW ↗</a></p>
                <ul className="division-modes" aria-label={`${item.name} modes`}>
                  {GAME_MODES.map((mode) => (
                    <li key={mode}>
                      <span className="division-mode-name">{mode}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>

        <div className="economy-brief" id="packs" aria-labelledby="economy-title">
          <div className="economy-brief-copy">
            <h3 id="economy-title">Packs</h3>
            <p>Matches stake virtual USD. Winners earn USD. Points are redeemed for packs in four tiers. Each pack holds 1 NFT, guaranteed at least the pack rarity.</p>
          </div>
          <PackPreview />
        </div>

        <div className="mechanics" aria-labelledby="mechanics-title">
          <div className="mechanics-head">
            <h3 id="mechanics-title">How it works</h3>
            <p>Matches stake virtual USD. FP means Frog Points for quests and pack redemption. FP cannot be transferred or withdrawn.</p>
          </div>
          <ol className="mechanics-flow">
            <li><span>01</span><strong>Apply</strong><p>Submit email, X username, and EVM wallet. Complete the X tasks.</p></li>
            <li><span>02</span><strong>Sign in</strong><p>Connect and sign with the registered wallet when games open. The session is saved.</p></li>
            <li><span>03</span><strong>Do quests</strong><p>Daily quests pay up to 130 FP. Weekly quests pay up to 500 FP. A weekly streak adds 40 FP.</p></li>
            <li><span>04</span><strong>Stake matches</strong><p>Arena stakes are $50, $100, or $250 virtual USD. Tournament entry is $250. Winners earn USD from the pool.</p></li>
            <li><span>05</span><strong>Redeem a pack</strong><p>FP is burned once when a pack is redeemed. Each pack holds 1 NFT and guarantees at least the pack rarity.</p></li>
            <li><span>06</span><strong>Claim and reveal</strong><p>Pay the claim fee and network gas only at claim. The pack opens and reveals 1 NFT to your wallet.</p></li>
          </ol>
          <div className="mechanics-grid">
            <article><span>QUEST FP</span><h4>130 FP daily</h4><p>Check in, play matches, win, and rotate games. Social quests pay 100 FP once. Referrals pay up to 200 FP per active player, capped at 1,000 FP weekly after a 7 day wait.</p></article>
            <article><span>MATCH USD</span><h4>Rake</h4><p>1v1 matches use a 5% rake. Arena and tournament matches use a 10% rake. Private matches have no stake.</p></article>
            <article><span>PACKS</span><h4>1 NFT per pack</h4><p>Common, Rare, Epic, and Legendary packs each reveal 1 NFT. The result is guaranteed at least the pack rarity. Mythic sits above the pack tiers.</p></article>
            <article><span>CLAIM FEE</span><h4>Claim fee</h4><p>Quests and matches do not charge a claim fee. Redeeming burns FP. Claiming pays the claim fee plus network gas.</p></article>
            <article><span>UNIQUE TOKENS</span><h4>Unique tokens</h4><p>Every token ID from 1 to 10,000 can be minted once. Once a token is claimed, it is locked out of every future pack.</p></article>
            <article><span>AFTER CLAIM</span><h4>OpenSea</h4><p>Apply, sign in, quest, stake, redeem, claim, reveal. Your NFT then sits in your wallet and can be traded on OpenSea.</p></article>
          </div>
        </div>

      </div>
    </section>
  )
}
