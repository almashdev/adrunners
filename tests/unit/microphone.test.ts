import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'
import config from '../../next.config'

// The Speak buttons (REQ-112, REQ-150) need the microphone. Our own pages may ask for it and nobody else's, and only these pages have the button.
test('only our own pages may use the microphone, and only these have a Speak button', async () => {
  const rules = (await config.headers!()).flatMap((r) => r.headers.filter((h) => h.key === 'permissions-policy').map((h) => [r.source, h.value] as const))
  expect(rules.map((r) => r[0])).toEqual(['/:path*', '/my-routes/:path*'])
  expect(rules[0]![1]).toBe('camera=(), microphone=(self), geolocation=()')
  // the distributor's page (0086) stamps a photo with its place; nobody else may ask for one
  expect(rules[1]![1]).toBe('camera=(self), microphone=(self), geolocation=(self)')
  const withButton = execFileSync('grep', ['-rl', '<VoiceEnhancer', 'src'], { encoding: 'utf8' }).trim().split('\n').sort()
  expect(withButton).toEqual(['src/app/(site)/my-request/[token]/page.tsx', 'src/app/(site)/request/page.tsx', 'src/app/my-routes/[token]/page.tsx', 'src/app/staff/layout.tsx'])
  // without a staff sign-in there is a limit for one address and one for everybody together
  expect(readFileSync('src/server/voice.ts', 'utf8')).toMatch(/voice:visitor:[\s\S]*voice:visitors/)
})
