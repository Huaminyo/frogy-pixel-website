import { divisions } from '@/lib/divisions'

export const WHITELIST_ALLOCATIONS = {
  game: 8150,
  referral: 750,
  agents: 600,
  team: 500,
} as const

export const WHITELIST_STATUSES = ['pending_review', 'approved', 'rejected'] as const
export type WhitelistStatus = (typeof WHITELIST_STATUSES)[number]

export const REFERRAL_CODE_PATTERN = /^[a-f0-9]{24}$/
export const EMAIL_MAX_LENGTH = 254

export function isWhitelistStatus(value: unknown): value is WhitelistStatus {
  return typeof value === 'string' && (WHITELIST_STATUSES as readonly string[]).includes(value)
}

export function getDivisionName(id: string) {
  return divisions.find((division) => division.id === id)?.name ?? id
}

export function isGameCategory(value: unknown): value is string {
  return typeof value === 'string' && divisions.some((division) => division.id === value)
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (email.length < 6 || email.length > EMAIL_MAX_LENGTH) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null
  return email
}

export function normalizeReferralCodeInput(value: unknown): { state: 'empty' } | { state: 'valid'; code: string } | { state: 'invalid' } {
  if (value === undefined || value === null) return { state: 'empty' }
  if (typeof value !== 'string') return { state: 'invalid' }
  const code = value.trim().toLowerCase()
  if (!code) return { state: 'empty' }
  return REFERRAL_CODE_PATTERN.test(code) ? { state: 'valid', code } : { state: 'invalid' }
}

export function buildReferralUrl(origin: string, code: string) {
  return `${origin}/?ref=${code}#whitelist`
}
