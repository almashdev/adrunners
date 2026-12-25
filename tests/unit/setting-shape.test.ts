import { expect, test } from 'vitest'
import { sameShape } from '@/server/setting-shape'

test('a list setting keeps its form', () => {
  const tiers = [[2, 500], [3, 1000]]
  expect(sameShape(tiers, [[2, 600], [4, 900], [8, 1200]])).toBe(true)
  for (const bad of [[[2]], [[2, '500']], [2, 500], [], [[2, -5]], {}, 'x', null]) expect(sameShape(tiers, bad)).toBe(false)
  const prizes = [{ label: 'a', weight: 5, percent_bp: 500 }, { label: 'b', weight: 1, amount_cents: 100 }]
  expect(sameShape(prizes, [{ label: 'c', weight: 2, amount_cents: 900 }])).toBe(true)
  expect(sameShape(prizes, [{ label: 'c', weight: 2, percent: 900 }])).toBe(false)
  expect(sameShape({ on: true, per: { x: 1 } }, { on: false, per: { x: 3 } })).toBe(true)
  expect(sameShape({ on: true, per: { x: 1 } }, { on: true, per: { y: 1 } })).toBe(false)
})
