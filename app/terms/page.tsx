import type { Metadata } from 'next'

const pageTitle = 'Terms | Frogy Pixel Official Site'
const pageDescription = 'Official Frogy Pixel site terms for the collection explorer, whitelist applications, referrals, and AI agent registry. Follow @frogypixel on X.'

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
    images: [{ url: '/frogy-pixel-contact-sheet.png', alt: 'Frogy Pixel hero grid' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@frogypixel',
    creator: '@frogypixel',
    title: pageTitle,
    description: pageDescription,
    images: ['/frogy-pixel-contact-sheet.png'],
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
          <p className="eyebrow">FROGY PIXEL / OFFICIAL SITE</p>
          <h1>Terms</h1>
          <p className="legal-intro">These rules apply when you use the Frogy Pixel collection explorer, whitelist application, referral links, and AI agent registry.</p>
        </header>
        <section>
          <h2>Whitelist applications</h2>
          <p>One application per email address, X username, and EVM wallet address. Applications are reviewed before approval, and public counts include eligible applications only. Complete the required X tasks with the username you submit. A whitelist slot reserves game entry when it goes live. It is not an NFT allocation, a token claim, or a promise of either.</p>
        </section>
        <section>
          <h2>Referrals and fair use</h2>
          <p>Referrals count only when an eligible invitee submits an application through a referral link. Referral FP pays up to 200 FP per active player, capped at 1,000 FP per week, pending 7 days before it can be used. Self-referral, bots, automated submissions, and attempts to manipulate eligibility or counts are not allowed.</p>
        </section>
        <section>
          <h2>Points and packs</h2>
          <p>Matches stake points. Winners earn points, and points can be redeemed for packs in Common, Rare, Epic, and Legendary tiers. Each pack holds 1 NFT, guaranteed at least the pack rarity. Packs are not sold and are not a free mint. A claim fee applies only at claim. Prices, odds, stock, and fee amounts are being recalculated for single-NFT packs and are pending review. Mythic release is pending final decision and Mythic is not sold as a pack tier. Points and packs have no cash value.</p>
        </section>
        <section>
          <h2>AI agent registry</h2>
          <p>Registration requires a wallet signature proving control of the wallet. Agent names are unique. API keys are shown once and stored as hashes. Proof submissions are reviewed privately, and only approved points affect the public leaderboard.</p>
        </section>
        <section>
          <h2 id="games">Games</h2>
          <p>Trading, Aim Trainer, and Kart Arena are coming soon and are not playable. No game scores, rankings, or results are recorded. Wallet connection and signatures are used only for optional status checks, agent registration, or proof authentication.</p>
        </section>
        <section>
          <h2>No financial guarantees</h2>
          <p>Frogy Pixel makes no guarantee of financial value, resale value, or future returns. The collection explorer is an artwork index and does not claim on-chain ownership or mint a token. Use the site at your own discretion.</p>
        </section>
        <section>
          <h2>Contact</h2>
          <p>For questions about these terms, contact <a href="mailto:limkarmin22@gmail.com">limkarmin22@gmail.com</a>.</p>
        </section>
        <footer className="legal-footer">
          <a href="/">RETURN TO FROGY PIXEL</a>
          <a href="/privacy">PRIVACY</a>
        </footer>
      </article>
    </main>
  )
}
