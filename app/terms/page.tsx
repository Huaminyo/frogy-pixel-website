import type { Metadata } from 'next'

const pageTitle = 'Terms | Frogy Pixel Official Site'
const pageDescription = 'Official Frogy Pixel site terms for the collection explorer, whitelist applications, and referrals. Follow @frogypixel on X.'

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/terms' },
  openGraph: {
    type: 'website',
    url: '/terms',
    siteName: 'Frogy Pixel',
    title: pageTitle,
    description: pageDescription,
  },
  twitter: {
    card: 'summary_large_image',
    site: '@frogypixel',
    creator: '@frogypixel',
    title: pageTitle,
    description: pageDescription,
  },
}

export default function TermsPage() {
  return (
    <main className="legal-page">
      <div className="legal-topline">
        <a className="wordmark" href="/" aria-label="Frogy Pixel official site home">
          <span className="wordmark-mark" aria-hidden="true">F</span>
          <span>FROGY PIXEL</span>
        </a>
        <a className="legal-official-link" href="https://x.com/frogypixel" target="_blank" rel="noopener noreferrer">X / @FROGYPIXEL ↗</a>
      </div>
      <article className="legal-content">
        <header className="legal-header">
          <h1>Terms</h1>
          <p className="legal-intro">These rules apply when you use the Frogy Pixel collection explorer, whitelist application, and referral links.</p>
        </header>
        <section>
          <h2>Whitelist applications</h2>
          <p>One application per email address, X username, and EVM wallet address. Applications are reviewed before approval, and public counts include eligible applications only. Complete the required X tasks with the username you submit. A whitelist slot reserves game entry when it goes live. It is not an NFT allocation, a token claim, or a promise of either.</p>
        </section>
        <section>
          <h2>Referrals and fair use</h2>
          <p>Referrals count only when an eligible invitee submits an application through a referral link. Referrals pay up to $200 virtual USD per active player, capped at $1,000 per week, available after 7 days. Self-referral, bots, automated submissions, and attempts to manipulate eligibility or counts are not allowed.</p>
        </section>
        <section>
          <h2>Virtual USD and packs</h2>
          <p>Quests and matches pay virtual USD. Daily quests pay up to $130, weekly quests up to $500, and a weekly streak adds $40. Virtual USD can be redeemed for Common ($1,500), Rare ($4,000), Epic ($10,000), and Legendary ($25,000) packs. Each pack holds 1 NFT, guaranteed at least the pack rarity. A claim fee applies only at claim, plus network gas. Mythic sits above the pack tiers. Virtual USD cannot be transferred or withdrawn and has no cash value.</p>
        </section>
        <section>
          <h2 id="games">Games</h2>
          <p>Trading, Aim Trainer, and Kart Arena are playable at /play. Your virtual USD game balance is stored in your browser and is not recorded on our servers. Wallet connection and signatures are used only for optional status checks.</p>
        </section>
        <section>
          <h2>No financial guarantees</h2>
          <p>Frogy Pixel makes no guarantee of financial value, resale value, or future returns. The collection explorer is an artwork index and does not claim on-chain ownership or mint a token. Use the site at your own discretion.</p>
        </section>
        <section>
          <h2>Contact</h2>
          <p>For questions about these terms, contact <a href="https://x.com/frogypixel" target="_blank" rel="noreferrer">@frogypixel on X</a>.</p>
        </section>
        <footer className="legal-footer">
          <a href="/">RETURN TO FROGY PIXEL</a>
          <a href="/privacy">PRIVACY</a>
        </footer>
      </article>
    </main>
  )
}
