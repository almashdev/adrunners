import { expect, test } from 'vitest'
import { checkItems, rankItems } from '@almash/kit/search'
import { GROUPS, searchItems } from '@/features/search/items'

const items = searchItems([{ slug: 'oakville', name: 'Oakville' }, { slug: 'burlington', name: 'Burlington' }])

test('every item is a local path in a named group, listed once', () => {
  expect(checkItems(items, GROUPS)).toEqual([])
})
test('typing finds pages, areas and the sign-in door', () => {
  expect(rankItems(items, 'oakv')[0]?.h).toBe('/areas/oakville')
  expect(rankItems(items, 'pricing')[0]?.h).toBe('/pricing')
  expect(rankItems(items, 'sign in')[0]?.g).toBe('portals')
})
