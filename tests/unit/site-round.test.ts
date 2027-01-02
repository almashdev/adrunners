import { readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'

process.env.APP_LINK_SECRET ??= 'unit-test-link-secret'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/env', () => ({ env: { linkSecret: 'unit-test-link-secret', visitorSalt: 'salt' }, SLUG: 'adrunners' }))

test('the link of the run date emails opens only with its own signature', async () => {
  const { readRunNews, runNewsPath } = await import('@/server/links')
  const a = '0b9b2a3e-1111-4222-8333-444455556666', b = '0b9b2a3e-1111-4222-8333-444455556667', key = runNewsPath(a).replace('/run-news/', '')
  expect(readRunNews(key)).toBe(a)
  expect(readRunNews(key.replace(a, b))).toBeNull()
  expect(readRunNews(a)).toBeNull()
  expect(readRunNews(`${key}x`)).toBeNull()
})

test('one email holds every new date and area of a person', async () => {
  const { runNewsVars } = await import('@/server/run-news')
  const run = (area: string, id: string, open = 5) => ({ area, slug: area.toLowerCase(), run_id: id, run_date: '2027-02-01', open })
  expect(runNewsVars({ runs: [run('Oakville', 'r1', 1)], areas: [] }, 'https://x.test')).toEqual({ title: 'New run date in Oakville', runs: 'Oakville: February 1, 2027, 1 place open', url: 'https://x.test/request?area=oakville&run=r1' })
  const two = runNewsVars({ runs: [run('Oakville', 'r1'), run('Burlington', 'r2')], areas: [{ area: 'Etobicoke', slug: 'etobicoke' }] }, 'https://x.test')
  expect(two).toMatchObject({ title: 'New run dates in Oakville and Burlington', areas: 'Etobicoke', url: 'https://x.test/areas' })
  expect(runNewsVars({ runs: [], areas: [{ area: 'Etobicoke', slug: 'etobicoke' }] }, 'https://x.test').title).toBe('Now also in Etobicoke')
})

test('reviews: a link in the footer only when one is published, and no name', async () => {
  const { footerGroups, reviewLine } = await import('@/features/site/home-copy')
  const { reviewFrom } = await import('@/features/site/review-words')
  const has = (on: boolean) => footerGroups(false, on).some((g) => g.links.some((l) => l.href === '/reviews'))
  expect([has(false), has(true)]).toEqual([false, true])
  expect(reviewLine({ average: 4.5, count: 1 })).toBe('4.5 out of 5 from 1 review')
  expect(reviewFrom({ rating: 5, area: 'Oakville', industry: 'Plumbing', on: '2027-01-02', body: null })).toBe('Plumbing in Oakville, January 2027')
})

test('the app knows a hidden number as the website does', () => {
  const rule = "startsWith('Ends in ')"
  for (const f of ['src/features/staff/phone-hidden.ts', 'apps/adrunners-native/src/screens/staff/words.ts']) expect(readFileSync(f, 'utf8')).toContain(rule)
})
