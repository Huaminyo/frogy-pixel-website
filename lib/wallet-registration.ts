export type RegistrationConflict = 'wallet' | 'username' | 'existing'

type ExistingRegistration = { walletAddress: string; xUsername: string }

export function normalizeWalletAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const address = value.trim()
  return /^0x[a-fA-F0-9]{40}$/.test(address) ? address.toLowerCase() : null
}

export function normalizeXUsername(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const username = value.trim().replace(/^@/, '').toLowerCase()
  return /^[a-z0-9_]{1,15}$/.test(username) ? username : null
}

export function getRegistrationConflict(
  existing: ExistingRegistration | null,
  walletAddress: string,
  xUsername: string,
): RegistrationConflict | null {
  if (!existing) return null
  if (existing.walletAddress === walletAddress && existing.xUsername === xUsername) return 'existing'
  if (existing.walletAddress === walletAddress) return 'wallet'
  if (existing.xUsername === xUsername) return 'username'
  return null
}
