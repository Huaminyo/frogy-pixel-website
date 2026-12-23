import { divisionCardArt, divisions } from '@/lib/divisions'

export function GameDashboard() {
  return (
    <section id="divisions" className="chapter division-console" aria-labelledby="divisions-title">
      <div className="chapter-rail"><span>03 / GAME DASHBOARD</span><span>COMING SOON</span></div>
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">10 ORIGINAL DIVISIONS / ALL COMING SOON</p>
            <h2 id="divisions-title">Game divisions. <span>Coming soon.</span></h2>
            <p className="section-intro">The game dashboard is not playable yet. Every division below is coming soon, and no scores, rankings, or results are recorded until launch.</p>
          </div>
          <span className="stamp-chip">ALL 10 / COMING SOON</span>
        </div>

        <div className="division-grid" aria-label="Game divisions coming soon">
          {divisions.map((item, index) => (
            <article className="division-card" data-category={item.id} key={item.id} style={{ '--division': item.tint } as React.CSSProperties}>
              <div className="division-card-art">
                <img src={divisionCardArt[item.id]} alt={`${item.name} division artwork`} loading="lazy" decoding="async" />
                <span className="division-card-index">DIV / {String(index + 1).padStart(2, '0')}</span>
                <span className="division-card-supply mono">COMING SOON</span>
              </div>
              <div className="division-card-copy">
                <h3>{item.name}</h3>
                <p className="division-card-pov">{item.mode}</p>
                <span className="division-card-status">COMING SOON</span>
              </div>
            </article>
          ))}
        </div>

        <div className="dashboard-note">
          <p>Whitelist slots reserve entry to one game division when it goes live. No game is playable in this dashboard today.</p>
          <a className="hero-secondary" href="#whitelist">APPLY FOR WHITELIST <span aria-hidden="true">↑</span></a>
        </div>
      </div>
    </section>
  )
}
