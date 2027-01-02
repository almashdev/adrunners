import { expect, test, vi } from 'vitest'

// Platform REQ-154: what the browser reports becomes a To do only when our own code crashed.
const rpc = vi.fn(async (fn: string) => (fn === 'rate_check' ? true : 'ok'))
vi.mock('@/server/db', () => ({ rpc }))

const post = async (message: string, stack: string) => {
  const { POST } = await import('@/app/api/client-error/route')
  rpc.mockClear()
  const r = await POST(new Request('https://site.example.test/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json', host: 'site.example.test', origin: 'https://site.example.test' }, body: JSON.stringify({ message, stack, path: '/pricing' }) }))
  expect(r.status).toBe(200)
  return rpc.mock.calls.some(([fn]) => fn === 'site_error_log')
}
test('an error of a browser extension is kept off the To dos, one of ours is not', async () => {
  expect(await post('x is undefined', 'TypeError: x is undefined\n    at f (chrome-extension://abc/inject.js:1:20)')).toBe(false)
  expect(await post('Another script changed the page before it woke: Minified React error #418 at main: server div, browser h1', 'Error\n    at f (https://site.example.test/_next/static/a.js:1:2)')).toBe(false)
  expect(await post('Minified React error #418 at main > p: server "a", browser "a 9"', 'Error\n    at f (https://site.example.test/_next/static/a.js:1:2)')).toBe(true)
})
