'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createAppKit } from '@reown/appkit/react'
import { arbitrum, base, mainnet, optimism, polygon } from '@reown/appkit/networks'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import { WagmiProvider } from 'wagmi'
import type { ReactNode } from 'react'

const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
const networks = [mainnet, arbitrum, base, optimism, polygon] as [typeof mainnet, typeof arbitrum, typeof base, typeof optimism, typeof polygon]
const wagmiAdapter = projectId ? new WagmiAdapter({ networks, projectId, ssr: true }) : null

export const walletConnectAppKit = wagmiAdapter && projectId
  ? createAppKit({
      adapters: [wagmiAdapter],
      networks,
      projectId,
      metadata: {
        name: 'Frogy Pixel',
        description: 'Official site: https://frog-universe-website.vercel.app. Official X: @frogypixel.',
        url: 'https://frog-universe-website.vercel.app',
        icons: ['https://frog-universe-website.vercel.app/favicon.svg'],
      },
      allWallets: 'SHOW',
      features: { analytics: false, email: false, socials: [] },
      themeMode: 'dark',
      themeVariables: { '--w3m-accent': '#cdfb52' },
    })
  : null

const queryClient = new QueryClient()

export function WalletConnectProvider({ children }: Readonly<{ children: ReactNode }>) {
  if (!wagmiAdapter) return <>{children}</>

  return (
    <WagmiProvider config={wagmiAdapter.wagmiConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  )
}
