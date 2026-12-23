'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import useSWR, { mutate as globalMutate } from 'swr'
import { walletConnectAppKit } from '@/components/wallet-connect-provider'
import { normalizeWalletAddress } from '@/lib/wallet-registration'

export const WHITELIST_SESSION_KEY = '/api/whitelist/session'
export const WHITELIST_STATS_KEY = '/api/whitelist/stats'
export const AGENTS_KEY = '/api/agents'

export type WhitelistSessionApplication = {
  status: string
  email: string
  xUsername: string
  walletAddress: string
  category: string
  categoryName: string
  referralCode: string
  referralUrl: string
  referralCount: number
  createdAt: string
}

type SessionResponse = { authenticated: boolean; application?: WhitelistSessionApplication; error?: string }

type WalletProvider = {
  request: (args: { method: string; params?: readonly unknown[] }) => Promise<unknown>
  on?: (event: string, listener: (...args: unknown[]) => void) => void
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
}

type WalletSessionContextValue = {
  walletAddress: string | null
  session: WhitelistSessionApplication | null
  sessionLoading: boolean
  sessionError: string
  sessionBusy: boolean
  connectWallet: () => Promise<string>
  signMessage: (message: string, address: string) => Promise<string>
  connectAndSignIn: () => Promise<void>
  disconnect: () => Promise<void>
  clearSessionError: () => void
}

const WalletSessionContext = createContext<WalletSessionContextValue | null>(null)

async function fetchSession(url: string): Promise<SessionResponse> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Whitelist status is unavailable.')
  return response.json()
}

async function readJson(response: Response): Promise<{ error?: string; message?: string }> {
  try {
    return await response.json()
  } catch {
    return {}
  }
}

function getInjectedProvider() {
  if (typeof window === 'undefined') return undefined
  return (window as Window & { ethereum?: WalletProvider }).ethereum
}

export function shortenAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function useWalletSession() {
  const context = useContext(WalletSessionContext)
  if (!context) throw new Error('useWalletSession must be used inside WalletSessionProvider')
  return context
}

export function WalletSessionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [walletAddress, setWalletAddress] = useState<string | null>(null)
  const [sessionBusy, setSessionBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const providerRef = useRef<WalletProvider | null>(null)
  const { data, error: loadError, isLoading, mutate: mutateSession } = useSWR<SessionResponse>(WHITELIST_SESSION_KEY, fetchSession, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  const session = data?.authenticated && data.application ? data.application : null
  const sessionRef = useRef<WhitelistSessionApplication | null>(null)

  useEffect(() => {
    sessionRef.current = session
  }, [session])

  const revokeSession = useCallback(async () => {
    try {
      await fetch(WHITELIST_SESSION_KEY, { method: 'DELETE' })
    } catch {
      // The local state is still reset below when the network is unavailable.
    }
    await mutateSession().catch(() => undefined)
  }, [mutateSession])

  const handleAccountEvent = useCallback((next: string | null) => {
    setWalletAddress(next)
    const activeSession = sessionRef.current
    if (activeSession && next !== activeSession.walletAddress) {
      void revokeSession()
    }
  }, [revokeSession])

  useEffect(() => {
    const injected = getInjectedProvider()
    if (!injected) return
    let disposed = false
    const onAccountsChanged = (accounts: unknown) => {
      if (disposed) return
      const next = Array.isArray(accounts) ? normalizeWalletAddress(accounts[0]) : null
      handleAccountEvent(next)
    }
    void injected.request({ method: 'eth_accounts' }).then((accounts) => {
      if (disposed) return
      const account = Array.isArray(accounts) ? normalizeWalletAddress(accounts[0]) : null
      if (account) setWalletAddress((current) => current ?? account)
    }).catch(() => undefined)
    injected.on?.('accountsChanged', onAccountsChanged)
    return () => {
      disposed = true
      injected.removeListener?.('accountsChanged', onAccountsChanged)
    }
  }, [handleAccountEvent])

  useEffect(() => {
    const appKit = walletConnectAppKit
    if (!appKit) return
    let firstCallback = true
    const unsubscribe = appKit.subscribeAccount((account) => {
      const next = account.isConnected ? normalizeWalletAddress(account.address) : null
      if (firstCallback) {
        firstCallback = false
        if (next) setWalletAddress((current) => current ?? next)
        return
      }
      handleAccountEvent(next)
    }, 'eip155')
    return () => unsubscribe()
  }, [handleAccountEvent])

  const connectWallet = useCallback(async (): Promise<string> => {
    const injected = getInjectedProvider()
    if (injected) {
      const accounts = await injected.request({ method: 'eth_requestAccounts' })
      const address = Array.isArray(accounts) ? normalizeWalletAddress(accounts[0]) : null
      if (!address) throw new Error('The wallet did not return a valid EVM address.')
      providerRef.current = injected
      setWalletAddress(address)
      return address
    }

    const appKit = walletConnectAppKit
    if (!appKit) throw new Error('No EVM wallet was found in this browser. Open this page in a wallet-enabled browser to continue.')

    let provider = appKit.getWalletProvider() as WalletProvider | undefined
    let address: string | null = null
    if (provider) {
      try {
        const accounts = await provider.request({ method: 'eth_accounts' })
        address = Array.isArray(accounts) ? normalizeWalletAddress(accounts[0]) : null
      } catch {
        address = null
      }
    }

    if (!provider || !address) {
      address = await new Promise<string>((resolve, reject) => {
        let settled = false
        let modalOpened = false
        let timer = 0
        let unsubscribeAccount: (() => void) | undefined
        let unsubscribeState: (() => void) | undefined
        const cleanup = () => {
          window.clearTimeout(timer)
          unsubscribeAccount?.()
          unsubscribeState?.()
        }
        const settle = (action: () => void) => {
          if (settled) return
          settled = true
          cleanup()
          action()
        }
        timer = window.setTimeout(() => settle(() => reject(new Error('Wallet connection timed out. Try again.'))), 180000)
        unsubscribeAccount = appKit.subscribeAccount((account) => {
          if (account.isConnected && account.address) settle(() => resolve(account.address as string))
        }, 'eip155')
        unsubscribeState = appKit.subscribeState((state) => {
          if (!modalOpened || state.open) return
          const current = appKit.getAccount('eip155')
          if (!current?.isConnected) settle(() => reject(new Error('Wallet connection was cancelled.')))
        })
        modalOpened = true
        void appKit.open({ view: 'Connect', namespace: 'eip155' }).catch((reason) => {
          settle(() => reject(reason instanceof Error ? reason : new Error('Could not display the wallet selector.')))
        })
      })
      provider = appKit.getWalletProvider() as WalletProvider | undefined
    }

    const normalized = normalizeWalletAddress(address)
    if (!provider || !normalized) throw new Error('The wallet did not return a valid EVM account.')
    providerRef.current = provider
    setWalletAddress(normalized)
    return normalized
  }, [])

  const signMessage = useCallback(async (message: string, address: string) => {
    const provider = providerRef.current
      ?? getInjectedProvider()
      ?? (walletConnectAppKit?.getWalletProvider() as WalletProvider | undefined)
    if (!provider) throw new Error('Connect a wallet first.')
    const signature = await provider.request({ method: 'personal_sign', params: [message, address] })
    if (typeof signature !== 'string') throw new Error('The wallet did not return a signature.')
    return signature
  }, [])

  const connectAndSignIn = useCallback(async () => {
    setSessionBusy(true)
    setActionError('')
    try {
      const address = await connectWallet()
      const challengeResponse = await fetch(WHITELIST_SESSION_KEY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'challenge', walletAddress: address }),
      })
      const challenge = await readJson(challengeResponse)
      if (!challengeResponse.ok || typeof challenge.message !== 'string') {
        throw new Error(challenge.error || 'Could not create a wallet challenge.')
      }
      const signature = await signMessage(challenge.message, address)
      const loginResponse = await fetch(WHITELIST_SESSION_KEY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', walletAddress: address, message: challenge.message, signature }),
      })
      const login = await readJson(loginResponse)
      if (!loginResponse.ok) throw new Error(login.error || 'Could not start a status session.')
      await mutateSession()
      await globalMutate(WHITELIST_STATS_KEY)
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not check whitelist status.')
    } finally {
      setSessionBusy(false)
    }
  }, [connectWallet, mutateSession, signMessage])

  const disconnect = useCallback(async () => {
    setSessionBusy(true)
    setActionError('')
    await revokeSession()
    try {
      await walletConnectAppKit?.disconnect('eip155')
    } catch {
      // The session is already revoked on the server even if the wallet cannot be disconnected programmatically.
    }
    const injected = getInjectedProvider()
    if (injected) {
      try {
        await injected.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] })
      } catch {
        // Some injected wallets do not support permission revocation; local state is still cleared.
      }
    }
    providerRef.current = null
    setWalletAddress(null)
    setSessionBusy(false)
    await globalMutate(AGENTS_KEY).catch(() => undefined)
  }, [revokeSession])

  const clearSessionError = useCallback(() => setActionError(''), [])

  const value = useMemo<WalletSessionContextValue>(() => ({
    walletAddress,
    session,
    sessionLoading: isLoading,
    sessionError: actionError || (loadError ? 'Whitelist status is unavailable.' : ''),
    sessionBusy,
    connectWallet,
    signMessage,
    connectAndSignIn,
    disconnect,
    clearSessionError,
  }), [actionError, connectAndSignIn, connectWallet, disconnect, isLoading, loadError, session, sessionBusy, signMessage, walletAddress, clearSessionError])

  return <WalletSessionContext.Provider value={value}>{children}</WalletSessionContext.Provider>
}
