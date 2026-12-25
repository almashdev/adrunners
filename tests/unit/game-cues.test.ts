import { describe, expect, it } from 'vitest'
import { CUES } from '@almash/kit/fx'
import { cuePlan } from '@/features/games/cues'

describe('the sound of a game while it moves', () => {
  it.each(['wheel', 'doors', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery', 'blackjack', 'jar'])('%s plays known sounds, in order, within the length of the game', (kind) => {
    const plan = cuePlan(kind)
    expect(plan.length).toBeGreaterThan(0)
    plan.forEach(([ms, cue], i) => { expect(CUES[cue]).toBeTruthy(); expect(ms).toBeGreaterThanOrEqual(i ? plan[i - 1]![0] : 0); expect(ms).toBeLessThan(5000) })
  })
  it('the wheel ticks slower and slower', () => {
    const t = cuePlan('wheel').map(([ms]) => ms)
    expect(t.at(-1)! - t.at(-2)!).toBeGreaterThan((t[1]! - t[0]!) * 3)
  })
  it('a game with no plan is silent', () => { expect(cuePlan('scratch')).toEqual([]) })
})
