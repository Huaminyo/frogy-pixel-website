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
    <div className={`relative overflow-hidden bg-green-900 ${className}`} role="img" aria-label="Kart battle race with rival karts">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/track_grass.png" alt="" className="absolute inset-0 h-full w-full object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/track_asphalt.png" alt="" className="absolute left-1/2 top-0 h-full w-[48%] -translate-x-1/2 object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/track_curb.png" alt="" className="absolute left-[23%] top-0 h-full w-[4%] object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/track_curb.png" alt="" className="absolute right-[23%] top-0 h-full w-[4%] object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_tree.png" alt="" className="absolute -left-5 top-1 w-32" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_tree.png" alt="" className="absolute -right-5 bottom-0 w-32" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_coin.png" alt="" className="absolute left-[42%] top-[18%] w-12" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_blue.png" alt="" className="absolute left-[31%] top-2 w-20 -rotate-6" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_red.png" alt="" className="absolute right-[31%] top-5 w-20 rotate-6" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_shell.png" alt="" className="absolute left-1/2 top-[44%] w-11 -translate-x-1/2" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_barrier.png" alt="" className="absolute bottom-[18%] right-[29%] w-28" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/game-assets/kart_green.png" alt="" className="absolute bottom-0 left-1/2 w-28 -translate-x-1/2" />
    </div>
  )
}
