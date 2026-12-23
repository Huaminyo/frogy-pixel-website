export type PlayGameId = 'trading' | 'aim' | 'kart'
export type PlayMode = 'practice' | 'adventure' | '1v1' | 'arena'
export type ArenaSeats = 8 | 16 | 32

export const ARENA_SEATS: ArenaSeats[] = [8, 16, 32]
export const ONLINE_MATCH_SECONDS = 60
export const ARENA_SERVICE_FEE_RATE = 0.1
export const ONE_V_ONE_SERVICE_FEE_RATE = 0.05

export function poolFor(seats: number, stake: number, feeRate = ARENA_SERVICE_FEE_RATE) {
  const gross = seats * stake
  const fee = Math.round(gross * feeRate)
  return { gross, fee, payout: gross - fee }
}

export type AdventureLevel = {
  level: number
  targetScore: number
  targetLabel: string
  ruleLabel: string
  reward: number
  // Aim
  targetSize: number
  targetSpeed: number
  missLimit: number
  // Kart
  rivalPace: number
  hazardRate: number
  crashLimit: number
  // Trading
  profitTarget: number
  maxLeverage: number
  maxDrawdown: number
}

export function adventureLevel(game: PlayGameId, rawLevel: number): AdventureLevel {
  const level = Math.max(1, Math.min(50, Math.floor(rawLevel) || 1))
  const profitTarget = 10 + (level - 1) * 10
  const maxLeverage = level >= 20 ? 1 : level >= 15 ? 10 : level >= 10 ? 50 : level >= 5 ? 100 : 500
  const base = {
    level,
    reward: Math.min(10, 2 + level),
    targetSize: Math.max(54, 124 - level * 3),
    targetSpeed: 1 + (level - 1) * 0.16,
    missLimit: Math.max(5, 15 - Math.floor(level / 2)),
    rivalPace: Math.min(1.08, 0.68 + level * 0.018),
    hazardRate: Math.min(2.2, 1 + (level - 1) * 0.09),
    crashLimit: Math.max(3, 10 - Math.floor(level / 3)),
    profitTarget,
    maxLeverage,
    maxDrawdown: Math.max(25, 100 - level * 3),
  }
  if (game === 'aim') {
    const targetScore = 800 + (level - 1) * 400
    return { ...base, targetScore, targetLabel: `Reach ${targetScore.toLocaleString('en-US')} points`, ruleLabel: `No timer · ${base.missLimit} misses max · smaller, faster target` }
  }
  if (game === 'kart') {
    const targetScore = 1400 + (level - 1) * 550
    return { ...base, targetScore, targetLabel: `Reach ${targetScore.toLocaleString('en-US')} score`, ruleLabel: `No timer · ${base.crashLimit} crashes max · faster rivals and hazards` }
  }
  return {
    ...base,
    targetScore: 200 + profitTarget,
    targetLabel: `Reach $${profitTarget} FPUSD profit`,
    ruleLabel: `No timer · max ${maxLeverage}x leverage · fail below $${200 - base.maxDrawdown} equity`,
  }
}

export function bracketPairs(seats: ArenaSeats) {
  return Array.from({ length: seats / 2 }, (_, i) => [i + 1, seats - i] as const)
}
