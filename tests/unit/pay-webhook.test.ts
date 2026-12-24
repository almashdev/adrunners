import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ status: 'open', settled: 0 }))
vi.mock('server-only', () => ({}))
vi.mock('@/integrations/payments', () => ({ payDb: {} }))
vi.mock('@/server/db', () => ({ rpc: async () => h.status }))
vi.mock('@almash/kit/payments', () => ({ settlePayLink: async () => { h.settled += 1; return { ok: true } } }))
import { settleFromWebhook } from '@/server/pay-webhook'

const run = async (link: string, intent: string) => {
  h.status = link; const cancelIntent = vi.fn(async () => ({}))
  await settleFromWebhook({ retrieveIntent: async () => ({ status: intent }), cancelIntent } as never, 'l', 'i')
  return { let_go: cancelIntent.mock.calls.length, settled: h.settled }
}
describe('a payment on one of our links', () => {
  beforeEach(() => { h.settled = 0 })
  it('settles an open link', async () => { expect(await run('open', 'requires_capture')).toEqual({ let_go: 0, settled: 1 }) })
  it('lets the card go on a closed link, nothing is charged', async () => { expect(await run('canceled', 'requires_capture')).toEqual({ let_go: 1, settled: 0 }) })
  it('records money already taken on a closed link', async () => { expect(await run('expired', 'succeeded')).toEqual({ let_go: 0, settled: 1 }) })
})
