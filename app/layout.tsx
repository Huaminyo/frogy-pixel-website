import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { Archivo } from 'next/font/google'
import { WalletSessionProvider } from '@/components/wallet-session-provider'
import './globals.css'

const archivo = Archivo({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800', '900'], variable: '--font-archivo', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL('https://frog-universe-website.vercel.app'),
  title: 'Frogy Pixel',
  description: 'More than an NFT. The next digital asset. Play the games, earn FPUSD, redeem packs, and win your Frogy. Become one of 10,000.',
  applicationName: 'Frogy Pixel',
  alternates: { canonical: '/' },
  icons: { icon: '/favicon.svg', shortcut: '/favicon.svg', apple: '/favicon.svg' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'Frogy Pixel',
    title: 'Frogy Pixel',
    description: 'More than an NFT. The next digital asset. Play the games, earn FPUSD, redeem packs, and win your Frogy. Become one of 10,000.',
  },
  twitter: {
    card: 'summary_large_image',
    site: '@frogypixel',
    creator: '@frogypixel',
    title: 'Frogy Pixel',
    description: 'More than an NFT. The next digital asset. Play the games, earn FPUSD, redeem packs, and win your Frogy. Become one of 10,000.',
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
