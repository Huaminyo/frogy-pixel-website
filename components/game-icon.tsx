export type GameIconId = 'trading' | 'aim' | 'kart' | 'trading-sim' | 'aim-trainer' | 'kart-arena'

export function GameIcon({ id, className = '' }: { id: GameIconId; className?: string }) {
  if (id === 'trading' || id === 'trading-sim') {
    return (
      <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Trading chart icon" fill="none">
        <path d="M14 12v88h94" stroke="currentColor" strokeWidth="7" strokeLinecap="square" />
        <path d="M24 78l18-20 15 10 22-30 25 16" stroke="currentColor" strokeWidth="8" strokeLinejoin="miter" />
        <path d="M84 48h22v22" stroke="currentColor" strokeWidth="8" strokeLinecap="square" />
        <rect x="27" y="82" width="10" height="12" fill="currentColor" opacity=".45" />
        <rect x="45" y="70" width="10" height="24" fill="currentColor" opacity=".6" />
        <rect x="63" y="58" width="10" height="36" fill="currentColor" opacity=".75" />
        <rect x="81" y="42" width="10" height="52" fill="currentColor" />
      </svg>
    )
  }
  if (id === 'aim' || id === 'aim-trainer') {
    return (
      <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Aim target icon" fill="none">
        <circle cx="60" cy="60" r="42" stroke="currentColor" strokeWidth="8" />
        <circle cx="60" cy="60" r="25" stroke="currentColor" strokeWidth="7" opacity=".7" />
        <circle cx="60" cy="60" r="8" fill="currentColor" />
        <path d="M60 4v24M60 92v24M4 60h24M92 60h24" stroke="currentColor" strokeWidth="8" strokeLinecap="square" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Kart steering icon" fill="none">
      <circle cx="60" cy="60" r="43" stroke="currentColor" strokeWidth="9" />
      <circle cx="60" cy="60" r="13" stroke="currentColor" strokeWidth="7" />
      <path d="M20 52h27M73 52h27M60 73v30" stroke="currentColor" strokeWidth="9" strokeLinecap="square" />
      <path d="M52 14h16" stroke="currentColor" strokeWidth="9" strokeLinecap="square" />
    </svg>
  )
}
