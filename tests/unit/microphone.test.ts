import { expect, test } from 'vitest'
import config from '../../next.config'

// REQ-112: the Speak buttons need the microphone in the staff portal, and no public page may ask for it.
test('only the staff portal may use the microphone', async () => {
  const rules = (await config.headers!()).flatMap((r) => r.headers.filter((h) => h.key === 'permissions-policy').map((h) => [r.source, h.value] as const))
  expect(rules.map((r) => r[0])).toEqual(['/:path*', '/staff/:path*'])
  expect(rules[0]![1]).toContain('microphone=()')
  expect(rules[1]![1]).toContain('microphone=(self)')
})
