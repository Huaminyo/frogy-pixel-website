export type GameIconId = 'trading' | 'aim' | 'kart' | 'trading-sim' | 'aim-trainer' | 'kart-arena' | 'mystery'

export function GameIcon({ id, className = '' }: { id: GameIconId; className?: string }) {
  if (id === 'mystery') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/game-assets/mystery-game.webp"
        alt="Mystery game coming soon"
        className={`block h-full w-full object-cover object-center ${className}`}
      />
    )
  }

  if (id === 'trading' || id === 'trading-sim') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/game-assets/trading-candles.gif"
        alt="Animated green and red trading candles"
        className={`block h-full w-full object-cover ${className}`}
      />
    )
  }

  if (id === 'aim' || id === 'aim-trainer') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/game-assets/aim-trainer.gif"
        alt="Animated first person Aim Trainer shooting range with bullseye targets and a handheld pistol"
        className={`block h-full w-full object-cover ${className}`}
      />
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/game-assets/kart-arena.gif"
      alt="Animated top-down Kart Arena race with green, red, and blue karts"
      className={`block h-full w-full object-cover ${className}`}
    />
  )
}
