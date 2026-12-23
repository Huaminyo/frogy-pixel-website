import { redirect } from 'next/navigation'
import { GameIcon } from '@/components/game-icon'

const GAMES = [
  { id: 'trading', name: 'Trading', rule: 'Start with $200 virtual USD. Buy and sell coins for 60 seconds. Highest portfolio wins.' },
  { id: 'aim', name: 'Aim Trainer', rule: 'Hit targets for 30 seconds. Combo hits score more. Misses cost 25 points.' },
  { id: 'kart', name: 'Kart Arena', rule: 'Battle rival karts for 30 seconds. Grab coins, dodge barriers and rivals.' },
] as const

export default async function PlayHub({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  const { game } = await searchParams
  if (game === 'trading' || game === 'aim' || game === 'kart') redirect(`/play/${game}`)
  return (
    <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1a2e05_0%,#0a0a0a_55%)] text-neutral-100">
      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
        <header className="flex items-center justify-between gap-3">
          <a href="/" className="font-black tracking-wide">← FROGY PIXEL</a>
          <span className="text-xs font-black tracking-[.25em] text-lime-300">FULL SCREEN · LANDSCAPE ON PHONE</span>
        </header>
        <h1 className="mt-5 text-3xl font-black sm:mt-8 sm:text-6xl">Play. Win USD.</h1>
        <p className="mt-2 max-w-2xl text-neutral-400">Pick a game. Each one opens full screen on its own. Stake virtual USD, beat the rival score, winner payout is 1.9x stake after the 5% 1v1 rake.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {GAMES.map(g => (
            <a key={g.id} href={`/play/${g.id}`}
              className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 text-left transition duration-200 hover:-translate-y-1 hover:border-lime-400">
              <span className="block overflow-hidden bg-black"><GameIcon id={g.id} className="block aspect-[16/10] w-full" /></span>
              <span className="block p-4">
                <span className="block text-xl font-black">{g.name}</span>
                <span className="mt-1 block text-sm text-neutral-400">{g.rule}</span>
                <span className="mt-3 inline-block rounded-lg bg-lime-400 px-4 py-2 font-black text-black">PLAY FULL SCREEN ↗</span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </main>
  )
}
