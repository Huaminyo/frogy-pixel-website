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
            <p>Daily quests pay up to $130 virtual USD. Weekly quests pay up to $500, plus a $40 streak bonus. Redeem virtual USD for a pack. Each pack holds 1 NFT, guaranteed at least the pack rarity.</p>
          </div>
          <PackPreview />
        </div>

      </div>
    </section>
  )
}
