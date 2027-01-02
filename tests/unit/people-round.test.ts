import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildEmail } from '@/emails/catalogue'
import { batchText } from '@/features/unanswered/model'
import { batchText as inApp } from '../../apps/adrunners-native/src/screens/staff/sales/sales'

const door = vi.hoisted(() => vi.fn())
vi.mock('@/server/staff', () => ({ door }))
vi.mock('@/server/investor', () => ({ investorDeps: () => ({ brand: { name: 'AdRunners', origin: 'https://example.test', accent: '#111111', footer: 'AdRunners' } }) }))
import { Refusal } from '@/server/db'
import { answerBatch, writeEmail } from '@/server/staff-email'

const me = { id: 's1' } as never
const row = (key: string, channel: string, first: string | null, skip: string | null = null) => ({ key, kind: 'lead', name: key, preview: null, since: '', channel, to: `${key}@example.test`, send_id: `id-${key}`, first, skip })
let rows: unknown[] = [], sent: Array<[string, Record<string, unknown>]> = [], stop: string | null = null
beforeEach(() => {
  rows = [row('a', 'email', 'Ann'), { ...row('b', 'text', null), kind: 'text' }, row('c', 'email', 'Cy', 'They asked for no emails'), row('d', 'email', 'Dee')]; sent = []; stop = null
  door.mockReset(); door.mockImplementation(async (_s: unknown, call: string, name: string, p: Record<string, unknown>) => {
    if (name === 'whoami') return { name: 'Sol Sales' }
    if (name === 'answer_batch') return rows
    if (stop && p.id === stop) throw new Refusal('Email to this address does not arrive.')
    expect(call).toBe('staff_do'); sent.push([name, p]); return { ok: true }
  })
})

describe('one answer to several people', () => {
  it('the name goes in, or "there", the same on the site and in the app', () => {
    for (const f of [batchText, inApp]) { expect(f('Hi {name}, {Name}', 'Ann')).toBe('Hi Ann, Ann'); expect(f('Hi {name}', null)).toBe('Hi there'); expect(f('Hi {name}', '$&')).toBe('Hi $&') }
  })
  it('only who was ticked and may still be written to gets it', async () => {
    const r = await answerBatch(me, { subject: 'Your question, {name}', body: 'Hi {name}, yes.', keys: ['a', 'b', 'c', 'gone', 'a'] })
    expect(r).toEqual({ ok: true, message: 'Sent to 2 people. 2 left out. They were answered or may not be written to.' })
    expect(sent.map(([n, p]) => [n, p.id ?? p.thread, p.body])).toEqual([['lead_email', 'id-a', 'Hi Ann, yes.'], ['text_send', 'id-b', 'Hi there, yes.']])
    expect(sent[0]![1].subject).toBe('Your question, Ann'); expect(String(sent[0]![1].text)).toContain('Sol')
  })
  it('a lead who left only a phone number is texted by that number', async () => {
    rows = [{ ...row('a', 'text', 'Ann'), to: '+15550100499', since: '2027-01-01T10:00:00Z' }]
    expect((await answerBatch(me, { subject: 'S', body: 'Yes.', keys: ['a'] })).ok).toBe(true)
    expect(sent).toEqual([['text_send', { phone: '+15550100499', body: 'Yes.', since: '2027-01-01T10:00:00Z' }]])
  })
  it('one refusal stops nobody else and is said', async () => {
    stop = 'id-a'
    expect(await answerBatch(me, { subject: 'S', body: 'Yes.', keys: ['a', 'd'] })).toEqual({ ok: true, message: 'Sent to 1 person. 1 left out. Email to this address does not arrive.' })
  })
  it('says what is missing and sends nothing', async () => {
    for (const v of [{ subject: 'S', body: ' ', keys: ['a'] }, { subject: '', body: 'Yes.', keys: ['a'] }, { subject: 'S', body: 'Yes.', keys: [] }, { subject: 'S', body: 'x'.repeat(501), keys: ['b'] }, { subject: 'S', body: 'Yes.', keys: ['c'] }]) expect((await answerBatch(me, v)).ok).toBe(false)
    expect(sent).toEqual([])
  })
})

describe('emails of this round', () => {
  it('an email from a request carries the request, one from an advertiser does not', async () => {
    await writeEmail(me, { id: 'inbox:customer:1', booking: 'b1', subject: 'S', body: 'Hello' }); await writeEmail(me, { id: 'inbox:customer:1', subject: 'S', body: 'Hello' })
    expect(sent.map(([, p]) => p.booking)).toEqual(['b1', undefined])
  })
  it('the week lists each line as a row', () => {
    const m = buildEmail('staff_digest_weekly', { name: 'Sol Sales', role: 'Sales', lines: 'New leads|14\nQuotes sent|9', url: 'https://example.test/staff' }, { origin: 'https://example.test', supportEmail: 'sales@example.test' })
    expect(m.subject).toBe('Last week at AdRunners for Sales'); expect(m.text).toContain('New leads: 14')
  })
})
