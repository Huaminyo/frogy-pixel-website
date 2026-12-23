export type GameIconId = 'trading' | 'aim' | 'kart' | 'trading-sim' | 'aim-trainer' | 'kart-arena'

export function GameIcon({ id, className = '' }: { id: GameIconId; className?: string }) {
  if (id === 'trading' || id === 'trading-sim') {
    const candles = [
      [34, 112, 42, '#ef4444'], [62, 92, 48, '#a3e635'], [90, 104, 36, '#ef4444'],
      [118, 70, 52, '#a3e635'], [146, 84, 34, '#ef4444'], [174, 52, 56, '#a3e635'],
      [202, 66, 38, '#ef4444'], [230, 38, 58, '#a3e635'], [258, 54, 42, '#ef4444'],
      [286, 26, 62, '#a3e635'],
    ] as const
    return (
      <svg viewBox="0 0 320 200" className={className} role="img" aria-label="Animated trading chart moving up and down" preserveAspectRatio="xMidYMid slice">
        <rect width="320" height="200" fill="#061106" />
        {Array.from({ length: 9 }).map((_, i) => <line key={`v${i}`} x1={i * 40} y1="0" x2={i * 40} y2="200" stroke="#a3e635" strokeOpacity=".13" />)}
        {Array.from({ length: 6 }).map((_, i) => <line key={`h${i}`} x1="0" y1={i * 40} x2="320" y2={i * 40} stroke="#a3e635" strokeOpacity=".13" />)}
        {candles.map(([x, y, h, color], i) => (
          <g key={x} className="gp-candle" style={{ animationDelay: `${i * 0.13}s` }}>
            <line x1={x + 8} y1={y - 13} x2={x + 8} y2={y + h + 13} stroke={color} strokeWidth="4" />
            <rect x={x} y={y} width="16" height={h} fill={color} />
          </g>
        ))}
        <path className="gp-chart-line" d="M18 146 L50 116 L78 130 L106 92 L134 108 L162 66 L190 88 L218 48 L246 72 L302 24" fill="none" stroke="#ecfccb" strokeWidth="6" strokeLinejoin="round" />
        <circle className="gp-chart-dot" cx="302" cy="24" r="8" fill="#a3e635" stroke="#ecfccb" strokeWidth="4" />
        <path d="M282 18 H306 V42" fill="none" stroke="#a3e635" strokeWidth="7" />
      </svg>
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
