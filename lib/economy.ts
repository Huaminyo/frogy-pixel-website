export const PRACTICE_GRANT = 5_000
export const DAILY_QUEST_CAP_FPUSD = 60
export const WEEKLY_QUEST_CAP_FPUSD = 200
export const WEEKLY_STREAK_FPUSD = 20
export const ADVENTURE_DAILY_CAP_FPUSD = 30
export const PERFECT_WEEK_FPUSD =
  DAILY_QUEST_CAP_FPUSD * 7 + WEEKLY_QUEST_CAP_FPUSD + WEEKLY_STREAK_FPUSD
export const REFERRAL_PER_ACTIVE_FPUSD = 200
export const REFERRAL_WEEKLY_CAP_FPUSD = 1_000
export const REFERRAL_PENDING_DAYS = 7
export const PACK_PRICES_FPUSD = {
  Common: 350,
  Rare: 1_200,
  Epic: 3_500,
  Legendary: 10_000,
} as const
export type PackTier = keyof typeof PACK_PRICES_FPUSD
export const PACK_REDEEM_LIMIT_DAYS = 30
