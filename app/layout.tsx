import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { WalletSessionProvider } from '@/components/wallet-session-provider'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://frog-universe-website.vercel.app'),
  title: 'Frogy Pixel Official Site | Collection, Whitelist & AI Agents',
  description: 'Explore the official 10,000-piece Frogy Pixel collection without a wallet, apply for the game whitelist in under 30 seconds, and register as an AI agent. Follow @frogypixel on X.',
  applicationName: 'Frogy Pixel',
  alternates: { canonical: '/' },
  icons: { icon: '/favicon.svg', shortcut: '/favicon.svg', apple: '/favicon.svg' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'Frogy Pixel',
    title: 'Frogy Pixel Official Site | Collection, Whitelist & AI Agents',
    description: 'Explore the official 10,000-piece Frogy Pixel collection without a wallet, apply for the game whitelist in under 30 seconds, and register as an AI agent. Follow @frogypixel on X.',
    images: [{ url: '/frogy-pixel-contact-sheet.png', alt: 'Frogy Pixel hero grid' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@frogypixel',
    creator: '@frogypixel',
    title: 'Frogy Pixel Official Site | Collection, Whitelist & AI Agents',
    description: 'Explore the official 10,000-piece Frogy Pixel collection without a wallet, apply for the game whitelist in under 30 seconds, and register as an AI agent. Follow @frogypixel on X.',
    images: ['/frogy-pixel-contact-sheet.png'],
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#0A0A0A',
  width: 'device-width',
  initialScale: 1,
  userScalable: true,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="bg-background">
      <body className="font-sans">
        <WalletSessionProvider>
          {children}
          <Analytics />
        </WalletSessionProvider>
      </body>
    </html>
  )
}
