// Deterministic score-distribution check for Aim Trainer and Kart Arena.
//
// Scores decide who wins an existing stake pool. They never mint FPUSD:
// 1v1 pays 1.9x stake after the 5% fee, Arena rank 1 pays 90% of the
// pool after the 10% fee, and Adventure/quest FPUSD stay capped in
// lib/economy.ts. This script guards the score scale against drift.
import assert from 'node:assert/strict'

let seed = 123456789
const rnd = () => {
  seed = (1664525 * seed + 1013904223) >>> 0
  return seed / 4294967296
}
const norm = (mean, sd) =>
  mean + sd * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

const AIM = { cooldown: 0.35, base: 40, comboStep: 4, comboCap: 10, miss: 25 }
const KART = { distanceDivisor: 30, coin: 100, shell: 200, crash: 150 }

function aimMatch(profile) {
  let time = 0
  let score = 0
  let combo = 0
  let hits = 0
  let misses = 0
  while (time < 60) {
    time += Math.max(AIM.cooldown, norm(profile.interval, profile.intervalSd))
    if (time > 60) break
    if (rnd() < profile.accuracy) {
      combo++
      hits++
      score += AIM.base + Math.min(combo - 1, AIM.comboCap) * AIM.comboStep
    } else {
      misses++
      combo = 0
      score = Math.max(0, score - AIM.miss)
    }
  }
  return { score, hits, misses }
}

function kartMatch(profile) {
  const coins = clamp(Math.round(norm(profile.coins, 3)), 0, 42)
  const shells = clamp(Math.round(norm(profile.shells, 1.5)), 0, 16)
  const crashes = clamp(Math.round(norm(profile.crashes, 1.8)), 0, 20)
  const distance = (profile.speed * 60) / KART.distanceDivisor
  return {
    score: Math.max(
      0,
      Math.round(distance + coins * KART.coin + shells * KART.shell - crashes * KART.crash),
    ),
    coins,
    shells,
    crashes,
    distance: Math.round(distance),
  }
}

const profiles = {
  aim: {
    casual: { interval: 1.0, intervalSd: 0.18, accuracy: 0.65 },
    ordinary: { interval: 0.75, intervalSd: 0.13, accuracy: 0.75 },
    skilled: { interval: 0.45, intervalSd: 0.07, accuracy: 0.9 },
    expert: { interval: 0.35, intervalSd: 0.04, accuracy: 0.95 },
  },
  kart: {
    casual: { speed: 410, coins: 12, shells: 2, crashes: 8 },
    ordinary: { speed: 470, coins: 18, shells: 4, crashes: 5 },
    skilled: { speed: 590, coins: 25, shells: 8, crashes: 2 },
    expert: { speed: 620, coins: 30, shells: 12, crashes: 0 },
  },
}

function summarize(run, profile, samples = 20_000) {
  const rows = Array.from({ length: samples }, () => run(profile))
  const scores = rows.map((row) => row.score).sort((a, b) => a - b)
  const average = (key) => rows.reduce((sum, row) => sum + row[key], 0) / samples
  return {
    p10: Math.round(scores[Math.floor(samples * 0.1)]),
    median: Math.round(scores[Math.floor(samples * 0.5)]),
    p90: Math.round(scores[Math.floor(samples * 0.9)]),
    events: Object.fromEntries(
      Object.keys(rows[0])
        .filter((key) => key !== 'score')
        .map((key) => [key, Number(average(key).toFixed(1))]),
    ),
  }
}

const aim = Object.fromEntries(
  Object.entries(profiles.aim).map(([name, profile]) => [name, summarize(aimMatch, profile)]),
)
const kart = Object.fromEntries(
  Object.entries(profiles.kart).map(([name, profile]) => [name, summarize(kartMatch, profile)]),
)

console.table({ aim, kart })

// Comparable ordinary/skilled scales; neither game is a shortcut.
assert.ok(aim.ordinary.median >= 2_200 && aim.ordinary.median <= 2_900)
assert.ok(kart.ordinary.median >= 2_400 && kart.ordinary.median <= 3_200)
assert.ok(aim.skilled.median >= 6_000 && aim.skilled.median <= 8_000)
assert.ok(kart.skilled.median >= 4_300 && kart.skilled.median <= 5_700)
assert.ok(aim.expert.p90 < 12_000, 'expert Aim must stay under the server cap')
assert.ok(kart.expert.p90 < 9_000, 'expert Kart must stay under the server cap')
assert.ok(aim.casual.median < 1_600, 'casual Aim should not clear Adventure L1 in 60s')
assert.ok(kart.casual.median < 1_800, 'casual Kart should not clear Adventure L1 in 60s')

// Break-even win rates after fees.
const oneVOneBreakEven = 1 / 1.9
assert.ok(Math.abs(oneVOneBreakEven - 0.526315789) < 1e-9)
for (const seats of [8, 16, 32]) {
  const championBreakEven = 1 / (0.9 * seats)
  const perRoundBreakEven = championBreakEven ** (1 / Math.log2(seats))
  console.log(
    `Arena ${seats}: champion break-even ${(championBreakEven * 100).toFixed(2)}%, ` +
      `per-round ${(perRoundBreakEven * 100).toFixed(2)}%`,
  )
}
console.log(`1v1 break-even ${(oneVOneBreakEven * 100).toFixed(2)}%`)

// Pack timeline stays anchored to grant 100 + perfect quest 640/week.
// Score changes do not alter these prices or create FPUSD.
const grant = 100
const perfectDaily = 640 / 7
for (const [tier, price] of Object.entries({ Common: 350, Rare: 1200, Epic: 3500, Legendary: 10000 })) {
  console.log(`${tier}: ${((price - grant) / perfectDaily).toFixed(1)} days at perfect quest pace`)
}

console.log('Score calibration OK')
