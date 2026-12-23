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
    title: 'Match USD and pack points',
    detail: 'Stake virtual USD, win USD, redeem packs with points. Each pack holds 1 NFT, guaranteed at least the pack rarity.',
  },
]

export function RulesAndAllocations() {
  return (
    <section id="rules" className="chapter rules-chapter" aria-labelledby="rules-title">
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <h2 id="rules-title">Allocation and rules</h2>
          </div>
        </div>

        <div className="allocation-table-wrap">
          <table className="allocation-table">
            <caption className="sr-only">10,000-token allocation</caption>
            <thead>
              <tr><th scope="col">TRACK</th><th scope="col" className="numeric">ALLOCATION</th><th scope="col">HOW IT WORKS</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Game whitelist</th><td className="numeric">{WHITELIST_ALLOCATIONS.game.toLocaleString('en-US')}</td><td>Trading 1,000. Aim Trainer 900. Kart Arena 1,150. Other game categories 5,700.</td></tr>
              <tr><th scope="row">Referral Champions</th><td className="numeric">{WHITELIST_ALLOCATIONS.referral.toLocaleString('en-US')}</td><td>Eligible invitee applications.</td></tr>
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
