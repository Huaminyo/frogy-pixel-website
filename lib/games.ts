export type Division = {
  id: string
  name: string
  tint: string
  tagline: string
  description: string
}

export const GAME_MODES = ['Single (1v1)', 'Arena', 'Tournament'] as const

export const divisionCardArt: Record<string, string> = {
  'trading-sim': '/division-art/06-trading-sim-transparent.gif',
  'aim-trainer': '/division-art/08-aim-trainer-transparent.gif',
  'kart-arena': '/division-art/02-kart-arena-transparent.gif',
}

export const divisions: Division[] = [
  {
    id: 'trading-sim',
    name: 'Trading',
    tint: '#E9BA68',
    tagline: 'VIRTUAL TRADING / LIVE COIN PRICES',
    description: 'Draft coins at live market prices. Every match starts with a simulated $200 USD balance. Top portfolio value wins the single battle or the tournament. Virtual funds only.',
  },
  {
    id: 'aim-trainer',
    name: 'Aim Trainer',
    tint: '#CDFB52',
    tagline: 'FIRST-PERSON / THREE DRILLS',
    description: "Flick, track, and switch through three precision drills. Decoys cost points and your rival's score stays in view.",
  },
  {
    id: 'kart-arena',
    name: 'Kart Arena',
    tint: '#FF7A00',
    tagline: 'TOP-DOWN / KART RACE',
    description: 'Drift through the apex, route weapon crates, and time your takedowns. Respawn takes three seconds.',
  },
]
