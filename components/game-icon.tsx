export type GameIconId = 'trading' | 'aim' | 'kart' | 'trading-sim' | 'aim-trainer' | 'kart-arena'

function KartShape({ x, y, color, className = '', scale = 1 }: { x: number; y: number; color: string; className?: string; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}><g className={className}>
      <rect x="-30" y="-34" width="14" height="24" rx="4" fill="#111827" />
      <rect x="16" y="-34" width="14" height="24" rx="4" fill="#111827" />
      <rect x="-32" y="18" width="15" height="27" rx="4" fill="#111827" />
      <rect x="17" y="18" width="15" height="27" rx="4" fill="#111827" />
      <path d="M-18 42 L-13 -18 L0 -48 L13 -18 L18 42 L8 50 L-8 50 Z" fill={color} stroke="#050505" strokeWidth="4" />
      <path d="M-13 -14 L13 -14 L9 18 L-9 18 Z" fill="#111827" />
      <rect x="-4" y="-44" width="8" height="88" fill="#f8fafc" opacity=".85" />
      <rect x="-24" y="38" width="48" height="10" rx="3" fill="#111827" />
      <circle cx="-10" cy="-34" r="4" fill="#fef08a" /><circle cx="10" cy="-34" r="4" fill="#fef08a" />
    </g></g>
  )
}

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
      <svg viewBox="0 0 320 200" className={className} role="img" aria-label="Animated target shooting range" preserveAspectRatio="xMidYMid slice">
        <rect width="320" height="200" fill="#090b06" />
        <path d="M0 168 L320 168 L320 200 L0 200 Z" fill="#1a2e05" />
        {Array.from({ length: 7 }).map((_, i) => <line key={i} x1={i * 53} y1="0" x2={i * 53 - 35} y2="200" stroke="#a3e635" strokeOpacity=".1" />)}
        <g className="gp-target">
          <circle cx="226" cy="72" r="48" fill="#111827" stroke="#f8fafc" strokeWidth="7" />
          <circle cx="226" cy="72" r="34" fill="#ef4444" />
          <circle cx="226" cy="72" r="20" fill="#f8fafc" />
          <circle cx="226" cy="72" r="8" fill="#ef4444" />
          <circle className="gp-impact" cx="226" cy="72" r="13" fill="none" stroke="#facc15" strokeWidth="5" />
        </g>
        <line className="gp-tracer" x1="62" y1="154" x2="226" y2="72" stroke="#fde047" strokeWidth="5" strokeLinecap="round" />
        <circle className="gp-bullet" cx="62" cy="154" r="6" fill="#fef08a" />
        <g className="gp-crosshair" stroke="#a3e635" strokeWidth="5" fill="none">
          <circle cx="226" cy="72" r="58" strokeOpacity=".75" />
          <path d="M226 2 V34 M226 110 V142 M156 72 H188 M264 72 H296" />
        </g>
        <g transform="translate(18 142) rotate(-24)">
          <rect x="0" y="0" width="58" height="15" rx="4" fill="#111827" stroke="#a3e635" strokeWidth="3" />
          <rect x="48" y="-5" width="22" height="8" fill="#374151" />
          <path d="M12 14 L28 14 L22 42 L6 38 Z" fill="#111827" stroke="#a3e635" strokeWidth="3" />
          <path className="gp-muzzle" d="M74 2 L96 -8 L88 4 L104 6 L88 13 L94 24 L74 12 Z" fill="#facc15" />
        </g>
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 320 200" className={className} role="img" aria-label="Animated kart battle race" preserveAspectRatio="xMidYMid slice">
      <rect width="320" height="200" fill="#14532d" />
      <path d="M92 0 H228 L292 200 H28 Z" fill="#262626" />
      <path d="M92 0 L28 200 M228 0 L292 200" stroke="#facc15" strokeWidth="7" />
      <path className="gp-road-line" d="M160 0 L160 200" stroke="#f8fafc" strokeWidth="7" strokeDasharray="24 22" />
      <path className="gp-road-line" d="M126 0 L94 200 M194 0 L226 200" stroke="#f8fafc" strokeOpacity=".55" strokeWidth="5" strokeDasharray="20 24" />
      <KartShape x={104} y={58} color="#38bdf8" className="gp-kart-rival-a" scale={0.62} />
      <KartShape x={218} y={48} color="#f472b6" className="gp-kart-rival-b" scale={0.58} />
      <circle className="gp-shell" cx="160" cy="132" r="11" fill="#22c55e" stroke="#ecfccb" strokeWidth="4" />
      <KartShape x={160} y={142} color="#a3e635" className="gp-kart-player" scale={0.82} />
      <g stroke="#fef08a" strokeWidth="5" strokeLinecap="round">
        <path className="gp-speed" d="M58 150 H92" /><path className="gp-speed gp-speed-b" d="M228 158 H266" />
      </g>
    </svg>
  )
}
