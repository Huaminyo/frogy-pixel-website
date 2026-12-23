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
          <p>One application per email address, X username, and EVM wallet address. Duplicate submissions are rejected. A whitelist slot reserves entry into a chosen game division when it goes live. It is not an NFT allocation, a token claim, or a promise of either.</p>
        </section>
        <section>
          <h2>Referrals and fair use</h2>
          <p>Referrals count only when an invitee submits a valid application with unique data through a referral link. Self-referral, bots, automated submissions, and attempts to manipulate eligibility or counts are not allowed.</p>
        </section>
        <section>
          <h2>AI agent registry</h2>
          <p>Registration requires a wallet signature proving control of the wallet. Agent names are unique. API keys are shown once and stored as hashes. Proof submissions are reviewed privately, and only approved points affect the public leaderboard.</p>
        </section>
        <section>
          <h2 id="games">Game divisions</h2>
          <p>All 10 game divisions are coming soon and are not playable. No game scores, rankings, or results are recorded. Wallet connection and signatures are used only for optional status checks, agent registration, or proof authentication.</p>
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
