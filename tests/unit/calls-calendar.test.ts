// 0197 (almash REQ-150): the calendar file an email carries, which notices move a run day, the available times by day, and the app's copy of them.
import { describe, expect, it, vi } from 'vitest';
import { buildEmail } from '@/emails/catalogue';
import { byDay, callOutcome } from '@/features/calls/model';
import { callTime } from '@/lib/clock';
import { callTime as appCallTime } from '../../apps/adrunners-native/src/dates';
import { slotsByDay } from '../../apps/adrunners-native/src/screens/results/model';
import { isoDay } from '@almash/kit/time';

vi.mock('server-only', () => ({}));
const from = { name: 'AdRunners', email: 'team@people.example', host: 'site.example.test' };
const call = { key: 'call:11111111-2222-3333-4444-555555555555', starts: '2027-01-11T15:15:00Z', ends: '2027-01-11T15:30:00Z', title: 'Call with AdRunners', about: 'We call you.', url: 'https://site.example.test/call/x', off: false, sequence: 0 };
const unfold = (s: string) => s.replace(/\r\n /g, '');

describe('the calendar file', () => {
  it('a call is an invite in Toronto time that asks for no answer', async () => {
    const { calendarText } = await import('@/server/calendar');
    const s = calendarText(call, from, 'sam@people.example');
    expect(s).toContain('METHOD:REQUEST'); expect(s).toContain('DTSTART;TZID=America/Toronto:20270111T101500'); expect(s).toContain('UID:call-11111111-2222-3333-4444-555555555555@site.example.test');
    expect(unfold(s)).toContain('RSVP=FALSE:mailto:sam@people.example'); expect(unfold(s)).not.toContain('RSVP=TRUE');
    expect(s.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true); expect(s.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
  it('a change keeps the entry and a cancellation takes it away', async () => {
    const { calendarText } = await import('@/server/calendar');
    const off = calendarText({ ...call, off: true, sequence: 2 }, from, 'sam@people.example');
    expect(off).toContain('METHOD:CANCEL'); expect(off).toContain('SEQUENCE:2'); expect(off).toContain('STATUS:CANCELLED'); expect(off).toContain('UID:call-11111111-');
  });
  it('a run day and a route of several days are whole days, the last one with them, and block no time', async () => {
    const { calendarText } = await import('@/server/calendar');
    const s = calendarText({ ...call, key: 'route:11111111-2222-3333-4444-555555555555', starts: '2027-03-13', ends: '2027-03-14' }, from, 'sam@people.example');
    expect(s).toContain('DTSTART;VALUE=DATE:20270313\r\n'); expect(s).toContain('DTEND;VALUE=DATE:20270315\r\n');   // the clocks change that weekend
    expect(s).toContain('TRANSP:TRANSPARENT'); expect(s).not.toContain('VALARM');
  });
  it('a download names nobody', async () => {
    const { calendarText } = await import('@/server/calendar');
    expect(calendarText(call, from)).toContain('METHOD:PUBLISH'); expect(calendarText(call, from)).not.toContain('ATTENDEE');
  });
});

describe('which notice moves the run day', () => {
  const vars = { booking_id: 'b', number: 'AR-1', area: 'Oakville', run_date: '2027-03-01' };
  it('the booking invites, a new date updates, a cancellation takes away', async () => {
    const { runEvent } = await import('@/server/notices');
    const at = (code: string, v: Record<string, unknown> = vars) => { const e = runEvent({ code, audience: 'advertiser', vars: v }); return e && [e.key, e.starts, !!e.off, !!e.update_only]; };
    expect(at('advertiser_booking_confirmed')).toEqual(['run:b', '2027-03-01', false, false]);
    expect(at('advertiser_change_run_moved')).toEqual(['run:b', '2027-03-01', false, true]);
    expect(at('advertiser_booking_cancelled_by_us')![2]).toBe(true); expect(at('advertiser_cancellation_confirmed')![2]).toBe(true);
    expect(at('advertiser_booking_confirmed', { ...vars, run_date: null })).toBeNull();
    expect(runEvent({ code: 'staff_quote_paid', audience: 'staff', vars })).toBeNull();
  });
});

it('the sender puts the file on the email', async () => {
  const { withFiles } = await import('@/server/outbox');
  const sent: unknown[] = [], file = { filename: 'invite.ics', content: 'QQ==', content_type: 'text/calendar' };
  await withFiles({ send: async (m) => { sent.push(m); return { id: '1' }; } }, [file]).send({ to: 'a@people.example' } as never);
  expect(sent).toEqual([{ to: 'a@people.example', attachments: [file] }]);
});

it('the available times stand under their Toronto day, the same on the website and in the app', () => {
  const slots = ['2027-01-11T20:00:00Z', '2027-01-12T02:30:00Z', '2027-01-12T15:00:00Z'];
  expect(byDay(slots)).toEqual([{ day: '2027-01-11', slots: slots.slice(0, 2) }, { day: '2027-01-12', slots: slots.slice(2) }]);
  expect(slotsByDay(slots, isoDay)).toEqual(byDay(slots));
  expect(callTime(slots[1]!)).toBe('Monday, January 11 at 9:30 p.m.'); expect(appCallTime(slots[1]!)).toBe(callTime(slots[1]!));
  expect(callOutcome({ status: 'cancelled', cancelled_by: 'them' })).toBe('Cancelled by them');
});
it('the reason of a cancelled call is ours or nothing', () => {
  const site = { origin: 'https://site.example.test', supportEmail: '' }, v = { name: 'Sam', when: 'Monday, January 11 at 10:15 a.m.', url: 'https://site.example.test/call/x' };
  expect(buildEmail('call_cancelled', { ...v, by_us: 'yes', reason: 'We are away.' }, site).text).toContain('Why: We are away.');
  expect(buildEmail('call_cancelled', v, site).text).not.toMatch(/Why|sorry/);
});
