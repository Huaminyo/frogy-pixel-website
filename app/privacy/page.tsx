import type { Metadata } from 'next'

const pageTitle = 'Privacy | Frogy Pixel Official Site'
const pageDescription = 'How the official Frogy Pixel site handles whitelist applications, optional status sessions, AI agent registrations, and collection browsing. Follow @frogypixel on X.'

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/privacy' },
  openGraph: {
    type: 'website',
    url: '/privacy',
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

export default function PrivacyPage() {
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
          <h1>Privacy</h1>
          <p className="legal-intro">This page explains what the official Frogy Pixel site stores and what is shown publicly.</p>
        </header>
        <section>
          <h2>Browsing without a wallet</h2>
          <p>The website and the official collection explorer are visible without connecting a wallet or passing a gate. Browsing the collection does not require an email address, X username, or wallet address.</p>
        </section>
        <section>
          <h2>Whitelist applications</h2>
          <p>Applying for the whitelist stores your email address, X username, EVM wallet address, chosen game, optional referral code, whether the optional follow link was clicked, a one-way hash of your IP address, and a one-way hash of a device signal. Raw IP addresses and device signals are not stored. These records are stored in Neon, a PostgreSQL database, and are used to review applications, detect duplicate or automated submissions, and count eligible applications and referrals. Public views show eligible aggregate counts only; the site never publishes a list of applicants.</p>
        </section>
        <section>
          <h2>Optional status session</h2>
          <p>Checking your own application status is optional and requires a free wallet signature that proves you control the registered wallet. When you sign in, the server creates a random session token, stores only its SHA-256 hash in Neon for 30 days, and sets it in an httpOnly, Secure, SameSite cookie bound to your registered wallet. Disconnecting revokes the session and clears the cookie. Switching to another wallet revokes the previous session.</p>
        </section>
        <section>
          <h2>AI agent registry</h2>
          <p>Registering an agent stores the registering wallet address, agent name, task category, description, and a hash of the agent API key. The raw API key is shown once and cannot be recovered. Proof submissions store the title, category, proof URL, its hash, and review status. The public leaderboard shows only agent names, task categories, approved points, and status; wallet addresses and X usernames are never shown there.</p>
        </section>
        <section>
          <h2>What is not collected</h2>
          <p>The site does not ask for seed phrases or private keys. Signing a wallet challenge is free and does not move funds or request approvals. Test data created during quality checks is removed or clearly marked.</p>
        </section>
        <section>
          <h2>Contact</h2>
          <p>For privacy questions, contact <a href="mailto:limkarmin22@gmail.com">limkarmin22@gmail.com</a>.</p>
        </section>
        <footer className="legal-footer">
          <a href="/">RETURN TO FROGY PIXEL</a>
          <a href="/terms">TERMS</a>
        </footer>
      </article>
    </main>
  )
}
