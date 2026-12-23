export type GameIconId = 'trading' | 'aim' | 'kart' | 'trading-sim' | 'aim-trainer' | 'kart-arena'

export function GameIcon({ id, className = '' }: { id: GameIconId; className?: string }) {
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
      <div className={`relative overflow-hidden bg-black ${className}`} role="img" aria-label="First person shooting range with target and handheld shotgun">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/game-assets/bg_wood.png" alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/game-assets/curtain.png" alt="" className="absolute inset-x-0 top-0 h-10 w-full object-cover" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/game-assets/crate.png" alt="" className="absolute bottom-2 left-2 w-16" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/game-assets/target.png" alt="" className="absolute right-[18%] top-[16%] w-24" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/game-assets/crosshair.png" alt="" className="absolute right-[24%] top-[24%] w-10" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/game-assets/gun1.png" alt="" className="absolute -bottom-3 right-0 w-[72%] [image-rendering:pixelated]" />
      </div>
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
