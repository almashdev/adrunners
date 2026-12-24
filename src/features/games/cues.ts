import type { Cue } from '@almash/kit/fx'

// The sound of each game while it moves, so a wheel ticks as it slows and reels stop one by one. Times are milliseconds
// after the tap and follow the kit's own timing of the games. The kit plays the tap itself and the win; the sound switch
// mutes all of it.
type Plan = Array<[number, Cue]>
const every = (from: number, to: number, step: number, cue: Cue): Plan => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => [from + i * step, cue])
/** The wheel turns for five seconds and slows down: the ticks come fast, then further and further apart. */
const slowing = (count: number, ms: number): Plan => Array.from({ length: count }, (_, i) => [Math.round(ms * (1 - (1 - i / count) ** 0.45)), 'tick'] as [number, Cue])
const PLANS: Record<string, Plan> = {
  wheel: slowing(30, 4400),
  doors: [[60, 'whoosh'], [320, 'thud']],
  cups: every(120, 1500, 460, 'whoosh'),
  plinko: [...every(350, 1730, 230, 'tick'), [1960, 'thud']],
  pack: [[40, 'whoosh']],
  coin: [[40, 'whoosh'], [700, 'whoosh'], [1650, 'coin']],
  dice: [...every(120, 900, 130, 'tick'), [1100, 'thud']],
  slots: [...every(80, 2400, 116, 'tick'), [1300, 'thud'], [1900, 'thud'], [2500, 'thud']],
  drop: [[60, 'whoosh'], [420, 'tick'], [900, 'thud']],
  mystery: every(60, 600, 180, 'tick'),
  blackjack: [[60, 'tick']],
  jar: every(400, 1435, 90, 'tick'),
}
export const cuePlan = (kind: string): Plan => [...(PLANS[kind] ?? [])].sort((a, b) => a[0] - b[0])
