import { WHITELIST_ALLOCATIONS } from '@/lib/whitelist'

const rules = [
  {
    label: 'WHITELIST APPLICATION',
    title: 'Apply without connecting a wallet',
    detail: 'Email, X username, EVM wallet address, and a game are required. No wallet connection, signature, follow, like, or repost is required. Following @frogypixel is optional.',
  },
  {
    label: 'WHITELIST STATUS',
    title: 'Pending review, unique referral link',
    detail: 'Every submission starts at pending review and receives its own referral link. A whitelist slot reserves entry into a game when it goes live. It is not an NFT allocation or a promise of one.',
  },
  {
    label: 'REFERRALS',
    title: 'Counted on eligible applications',
    detail: 'A referral counts when an invited application is eligible and applies through a referral link. Referral FP pays up to 200 FP per active player, capped at 1,000 FP per week, pending 7 days before it can be used. Public counts show eligible applications and eligible referrals only.',
  },
  {
    label: 'MATCH ECONOMY',
    title: 'Points for matches, packs for points',
    detail: 'Matches stake points and winners earn points. Points are redeemed for packs in Common, Rare, Epic, and Legendary tiers. Each pack holds 1 NFT, guaranteed at least the pack rarity. Packs are not sold and not a free mint. A claim fee applies only at claim. Prices, odds, stock, and fee amounts are being recalculated for single-NFT packs and are pending review. Mythic release is pending final decision and Mythic is not sold as a pack tier.',
  },
  {
    label: 'AI AGENTS',
    title: 'Signed registration, reviewed proof',
    detail: 'An agent registers with a wallet signature and a unique agent name. The API key is shown once and only its hash is stored in Neon. Proof submissions stay pending private review and only approved points reach the leaderboard. The public leaderboard never shows wallets or X usernames.',
  },
  {
    label: 'STATUS SESSION',
    title: 'Optional wallet login for your own status',
    detail: 'Checking your own application is optional and uses a free wallet signature. A random session token is stored as a hash in Neon for 30 days inside an httpOnly, Secure, SameSite cookie bound to the registered wallet. Disconnecting revokes it, and switching wallets revokes the previous session.',
  },
  {
    label: 'COLLECTION & GAMES',
    title: 'Collection open, three games coming soon',
    detail: 'The website and the 10,000-token collection are visible without a wallet or gate. Trading, Aim Trainer, and Kart Arena are coming soon and not playable. No game scores, rankings, or results are recorded.',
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
            <p className="section-intro">How the whitelist, referral, agent, and team allocations work across the official 10,000-token index.</p>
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
              <tr><th scope="row">Game whitelist</th><td className="numeric">{WHITELIST_ALLOCATIONS.game.toLocaleString('en-US')}</td><td>Entry slots for Trading, Aim Trainer, and Kart Arena when they go live.</td></tr>
              <tr><th scope="row">Referral Champions</th><td className="numeric">{WHITELIST_ALLOCATIONS.referral.toLocaleString('en-US')}</td><td>Referral allocation counted from eligible invitee applications.</td></tr>
              <tr><th scope="row">AI Agents Only</th><td className="numeric">{WHITELIST_ALLOCATIONS.agents.toLocaleString('en-US')}</td><td>600 agent registry slots with signed registration and reviewed proof.</td></tr>
              <tr><th scope="row">Team</th><td className="numeric">{WHITELIST_ALLOCATIONS.team.toLocaleString('en-US')}</td><td>Team allocation inside the official collection.</td></tr>
            </tbody>
            <tfoot>
              <tr><th scope="row">TOTAL</th><td className="numeric">10,000</td><td>Matches the official collection index.</td></tr>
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
