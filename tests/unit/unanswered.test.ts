import { expect, test } from 'vitest'
import { sortUnanswered, waitWords } from '@/features/unanswered/model'

test('waiting time reads in words', () => {
  expect(waitWords(5)).toBe('5 min')
  expect(waitWords(135)).toBe('2 h 15 min')
  expect(waitWords(1500)).toBe('1 d 1 h')
  expect(waitWords(-3)).toBe('0 min')
})
test('missed calls come first, then texts, then leads, longest wait first', () => {
  const rows = [{ kind: 'lead', waiting_since: '2026-12-01T08:00:00Z' }, { kind: 'text', waiting_since: '2026-12-01T09:00:00Z' }, { kind: 'missed_call', waiting_since: '2026-12-01T11:00:00Z' }, { kind: 'missed_call', waiting_since: '2026-12-01T10:00:00Z' }]
  expect(sortUnanswered(rows).map((r) => r.waiting_since)).toEqual(['2026-12-01T10:00:00Z', '2026-12-01T11:00:00Z', '2026-12-01T09:00:00Z', '2026-12-01T08:00:00Z'])
})
test('a waiting chat comes before a missed call', () => {
  const rows = [{ kind: 'missed_call', waiting_since: '2026-12-01T08:00:00Z' }, { kind: 'chat', waiting_since: '2026-12-01T12:00:00Z' }]
  expect(sortUnanswered(rows).map((r) => r.kind)).toEqual(['chat', 'missed_call'])
})
