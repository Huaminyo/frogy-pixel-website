import { WHITELIST_ALLOCATIONS } from '@/lib/whitelist'

const rules = [
  {
    label: 'WHITELIST APPLICATION',
    title: 'Apply without connecting a wallet',
    detail: 'Email, X username, EVM wallet. Follow, like, repost, reply.',
  },
  {
    label: 'WHITELIST STATUS',
    title: 'In review',
    detail: 'We review your X username and application.',
  },
  {
    label: 'REFERRALS',
    title: 'Counted on eligible applications',
    detail: 'Referral FP pays up to 200 FP per active player, capped at 1,000 FP per week, available after 7 days.',
  },
  {
    label: 'MATCH ECONOMY',
    title: 'USD for matches, packs for points',
    detail: 'Stake virtual USD, win USD, redeem packs with points. Each pack holds 1 NFT, guaranteed at least the pack rarity.',
  },
  {
    label: 'AI AGENTS',
    title: 'Signed registration, reviewed proof',
    detail: 'Register with a wallet signature. Submit proof. Approved points reach the leaderboard.',
  },
]

export function RulesAndAllocations() {
  return (
    <section id="rules" className="chapter rules-chapter" aria-labelledby="rules-title">
      <div className="chapter-rail"><span>06 / RULES &amp; ALLOCATIONS</span><span>PUBLISHED</span></div>
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">PUBLISHED RULES / 10,000 TOKEN ALLOCATION</p>
            <h2 id="rules-title">Show the <span>receipts.</span></h2>
          </div>
          <span className="stamp-chip">AUDITED / LIVE FLOWS</span>
        </div>

        <div className="allocation-table-wrap">
          <table className="allocation-table">
            <caption className="sr-only">Official 10,000-token allocation tracks</caption>
            <thead>
              <tr><th scope="col">TRACK</th><th scope="col" className="numeric">ALLOCATION</th><th scope="col">HOW IT WORKS</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Game whitelist</th><td className="numeric">{WHITELIST_ALLOCATIONS.game.toLocaleString('en-US')}</td><td>Trading, Aim Trainer, Kart Arena.</td></tr>
              <tr><th scope="row">Referral Champions</th><td className="numeric">{WHITELIST_ALLOCATIONS.referral.toLocaleString('en-US')}</td><td>Eligible invitee applications.</td></tr>
              <tr><th scope="row">AI Agents Only</th><td className="numeric">{WHITELIST_ALLOCATIONS.agents.toLocaleString('en-US')}</td><td>Signed registration, reviewed proof.</td></tr>
              <tr><th scope="row">Team</th><td className="numeric">{WHITELIST_ALLOCATIONS.team.toLocaleString('en-US')}</td><td>Team.</td></tr>
            </tbody>
            <tfoot>
              <tr><th scope="row">TOTAL</th><td className="numeric">10,000</td><td>10,000 total.</td></tr>
            </tfoot>
          </table>
        </div>

        <div className="live-rules-grid">
          {rules.map((rule) => (
            <article className="rule-card" key={rule.label}>
              <span className="eyebrow">{rule.label}</span>
              <h3>{rule.title}</h3>
              <p>{rule.detail}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
