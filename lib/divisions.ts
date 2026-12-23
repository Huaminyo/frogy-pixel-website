export type Division = {
  id: string
  name: string
  pov: string
  tint: string
  mode: string
  format: string
  skill: string
  mechanic: string
  scoring: string
  modifier: string
  trait: string
}

export const divisionCardArt: Record<string, string> = {
  basketball: '/division-art/01-basketball-transparent.gif',
  'kart-arena': '/division-art/02-kart-arena-transparent.gif',
  football: '/division-art/03-football-transparent.gif',
  'io-arena': '/division-art/04-io-arena-transparent.gif',
  'battle-arena': '/division-art/05-battle-arena-transparent.gif',
  'trading-sim': '/division-art/06-trading-sim-transparent.gif',
  memory: '/division-art/07-memory-duel-transparent.gif',
  'aim-trainer': '/division-art/08-aim-trainer-transparent.gif',
  'puzzle-versus': '/division-art/09-puzzle-versus-transparent.gif',
  rhythm: '/division-art/10-rhythm-transparent.gif',
}

export const divisions: Division[] = [
  { id: 'basketball', name: 'Basketball', pov: 'SIDE VIEW / 1v1', tint: '#CDFB52', mode: 'Side-view 1v1 duel', format: 'First to 21 · win by 2 · 90s cap', skill: 'court IQ', mechanic: 'Handle the ball. Sell the fake. Read the steal window. Time the release.', scoring: '1 · Build a lane with dribble and crossover. 2 · Make the defender bite on a pump fake. 3 · Beat the meter, the block, and the clock.', modifier: 'Heavy floor', trait: 'Split-Grip Soles' },
  { id: 'kart-arena', name: 'Kart Arena', pov: 'TOP-DOWN / KART', tint: '#FF7A00', mode: 'Top-down kart arena', format: '90 seconds · 8-player free-for-all', skill: 'route control', mechanic: 'Drift, cut the inside line, and time a weapon crate. Takedowns respawn in 3s.', scoring: '1 · Hold clean drift through apexes. 2 · Route weapons, do not waste them. 3 · Control the objective before the heat ends.', modifier: 'Loose gravel', trait: 'Apex Dust' },
  { id: 'football', name: 'Football Penalty', pov: 'BEHIND THE SPOT / PITCH', tint: '#75BDA8', mode: 'Penalty shootout duel', format: 'Best of 5 kicks · sudden death', skill: 'read + bluff', mechanic: 'Shooter chooses zone and power. Keeper reads tells, dives, and remembers shot history.', scoring: '1 · Mask your power tell. 2 · Read the keeper’s history. 3 · Win sudden death with a clean read.', modifier: 'Late whistle', trait: 'Keeper’s Glove' },
  { id: 'io-arena', name: 'IO Arena', pov: 'TOP-DOWN / ABSORB', tint: '#50F0D2', mode: 'Top-down absorb arena', format: '16 frogs · growing pond · 90 seconds', skill: 'risk timing', mechanic: 'Absorb to grow. Split-lunge to hunt. Eject mass to bait. Viruses punish greedy lines.', scoring: '1 · Farm without giving up escape routes. 2 · Split only on a confirmed angle. 3 · Outlast the poison ring.', modifier: 'Twin viruses', trait: 'Mass Ejector' },
  { id: 'battle-arena', name: 'Battle Arena', pov: 'TOP-DOWN / BRAWLER', tint: '#BE5AFF', mode: 'Top-down brawler', format: '10 frogs · shrinking ring · last standing', skill: 'spacing', mechanic: 'Strafe, ration ammo, charge Super, take power cubes, and route around the poison ring.', scoring: '1 · Keep an angle advantage. 2 · Spend ammo on a confirmed hit. 3 · Save Super for the closing ring.', modifier: 'Hot ring', trait: 'Ring Salvager' },
  { id: 'trading-sim', name: 'Trading Sim', pov: 'CHART TERMINAL / VIRTUAL ONLY', tint: '#E9BA68', mode: 'Chart-terminal simulator', format: '90 seconds · virtual funds · 1–20× leverage', skill: 'risk discipline', mechanic: 'Go long or short on a live simulation. Watch the liquidation line and size for the drawdown.', scoring: '1 · PnL moves the score. 2 · Drawdown subtracts from it. 3 · Liquidation ends the run. Virtual funds only.', modifier: 'Thin book', trait: 'Risk Ledger' },
  { id: 'memory', name: 'Memory Duel', pov: 'RUNE GRID / MEMORY', tint: '#00E5FF', mode: 'Rune-grid memory duel', format: 'Shared pattern · fastest clean repeat scores', skill: 'working memory', mechanic: 'The shared sequence grows each round. Repeat cleanly and faster than your opponent.', scoring: '1 · Store the full sequence. 2 · Hit the same inputs without drift. 3 · A wrong press adds a point to the rival.', modifier: 'No rehearsal', trait: 'Recall Lining' },
  { id: 'aim-trainer', name: 'Aim Trainer', pov: 'FIRST-PERSON / TRIATHLON', tint: '#CDFB52', mode: 'First-person triathlon', format: '20s flick · 20s track · 20s switch', skill: 'precision', mechanic: 'Three drills. Center-weighted targets. Decoys subtract. Your rival score bar stays in view.', scoring: '1 · Flick on clean targets. 2 · Track the moving arc. 3 · Switch only on the call. Decoys subtract.', modifier: 'Small targets', trait: 'Centerpoint Lens' },
  { id: 'puzzle-versus', name: 'Puzzle Versus', pov: 'DUAL BOARDS / VERSUS', tint: '#A855F7', mode: 'Dual-board puzzle versus', format: 'First to 3 rounds · clear lines to attack', skill: 'board reading', mechanic: 'Clears send garbage rows. Chain combos to build pressure. Back-to-back keeps the board alive.', scoring: '1 · Clear against the next piece. 2 · Chain without a gap. 3 · B2B sends garbage. First to 3 sets.', modifier: 'Blind next piece', trait: 'Garbage Guard' },
  { id: 'rhythm', name: 'Rhythm', pov: 'VERTICAL LANES / DAILY TRACK', tint: '#FF0080', mode: 'Vertical-lane rhythm game', format: 'Daily song · hit the beat · build combo', skill: 'timing', mechanic: 'Everyone plays the same song and mods. Hit the lane. Keep combo. Perfect / Great / Good / Miss.', scoring: '1 · Perfect hits hold the combo. 2 · Great and Good preserve accuracy with less weight. 3 · Accuracy breaks equal scores.', modifier: 'Off-beat cues', trait: 'Tempo Shell' },
]
