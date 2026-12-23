import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { Archivo } from 'next/font/google'
import { WalletSessionProvider } from '@/components/wallet-session-provider'
import './globals.css'

const archivo = Archivo({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800', '900'], variable: '--font-archivo', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL('https://frog-universe-website.vercel.app'),
  title: 'Frogy Pixel',
  description: '10,000 animated GIF NFTs. Whitelist, games, packs, collection, and AI agents.',
  applicationName: 'Frogy Pixel',
  alternates: { canonical: '/' },
  icons: { icon: '/favicon.svg', shortcut: '/favicon.svg', apple: '/favicon.svg' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'Frogy Pixel',
    title: 'Frogy Pixel',
    description: '10,000 animated GIF NFTs. Whitelist, games, packs, collection, and AI agents.',
  },
  twitter: {
    card: 'summary_large_image',
    site: '@frogypixel',
    creator: '@frogypixel',
    title: 'Frogy Pixel',
    description: '10,000 animated GIF NFTs. Whitelist, games, packs, collection, and AI agents.',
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
    <html lang="en" className={`bg-background ${archivo.variable}`}>
      <body className="font-sans">
        <WalletSessionProvider>
          {children}
          <Analytics />
        </WalletSessionProvider>
      </body>
    </html>
  )
}
