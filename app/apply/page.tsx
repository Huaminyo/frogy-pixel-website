import type { Metadata } from 'next'
import { SiteHeader } from '@/components/site-header'
import { WhitelistConsole } from '@/components/whitelist-console'

const pageTitle = 'Whitelist | Frogy Pixel'
const pageDescription = 'Apply for the Frogy Pixel whitelist. Complete the X tasks and submit your email, X username, and EVM wallet address.'

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: '/apply' },
  openGraph: {
    type: 'website',
    url: '/apply',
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

export default function ApplyPage() {
  return (
    <>
      <SiteHeader />
      <main className="apply-page">
        <div className="content-wrap">
          <WhitelistConsole />
          <footer className="site-footer apply-footer">
            <a className="wordmark footer-wordmark" href="/"><span className="wordmark-mark" aria-hidden="true">F</span><span>FROGY PIXEL</span></a>
            <nav className="footer-links" aria-label="Links">
              <a href="https://x.com/frogypixel" target="_blank" rel="noopener noreferrer">X @frogypixel</a>
              <a href="/privacy">Privacy</a>
              <a href="/terms">Terms</a>
            </nav>
          </footer>
        </div>
      </main>
    </>
  )
}
