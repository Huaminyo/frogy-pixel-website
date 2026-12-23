const frogPixels = [
  '...GGG..',
  '..GWWWG.',
  '.GWWBWGG',
  '.GWWBWGG',
  'GGGGGGGG',
  '.GGGGGG.',
  '..GGGG..',
  '.G..G.G.',
]

export function PixelFrog({ label, variant = 'bright' }: { label: string; variant?: 'bright' | 'quiet' }) {
  return (
    <span className={`pixel-frog is-${variant}`} role="img" aria-label={label}>
      {frogPixels.join('').split('').map((pixel, index) => <i className={`frog-pixel${pixel === '.' ? ' is-empty' : ` is-${pixel === 'G' ? 'shell' : pixel === 'W' ? 'eye' : 'pupil'}`}`} key={index} />)}
    </span>
  )
}
