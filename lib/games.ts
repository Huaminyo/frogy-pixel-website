export type Division = {
  id: string
  name: string
  tint: string
  tagline: string
  description: string
}

export const GAME_MODES = ['Single (1v1)', 'Arena', 'Tournament'] as const


export const divisions: Division[] = [
  {
    id: 'trading-sim',
    name: 'Trading',
    tint: '#E9BA68',
    tagline: 'VIRTUAL TRADING / LIVE COIN PRICES',
    description: 'Long or short BTC, ETH, SOL, DOGE, and PEPE with a $200 virtual balance for 60 seconds.',
  },
  {
    id: 'aim-trainer',
    name: 'Aim Trainer',
    tint: '#CDFB52',
    tagline: 'FIRST-PERSON / THREE DRILLS',
    description: 'Shoot targets with a first-person shotgun. Avoid decoys and obstacles.',
  },
  {
    id: 'kart-arena',
    name: 'Kart Arena',
    tint: '#FF7A00',
    tagline: 'TOP-DOWN / KART RACE',
    description: 'Collect coins, shell rival karts, and dodge hazards. Highest score wins.',
  },
]
