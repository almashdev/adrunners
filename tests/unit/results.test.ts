import { describe, expect, it } from 'vitest';
import { matchRoute } from '@/features/mobile/contract';
import { RESULTS_ROUTES } from '@/features/mobile/routes-results';
import { STAFF_READS } from '@/features/mobile/routes-staff';
import { deviceOf, fillDays, mapsHref, niceTop, returnTimes, SCAN_CODE, telHref, webAddress } from '@/features/results/model';
import { isFree, isFull, isTaken, otherOptions } from '@/features/waitlist/rules';
import type { SiteArea } from '@/lib/site-types';

const T = 'a'.repeat(64);
describe('results', () => {
  it('keeps only a rough device type', () => {
    expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148')).toBe('phone');
    expect(deviceOf('Mozilla/5.0 (Linux; Android 16; Pixel) Mobile Safari')).toBe('phone');
    expect(deviceOf('Mozilla/5.0 (Linux; Android 16; SM-X900) Safari')).toBe('tablet');
    expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('computer');
    expect(deviceOf(null)).toBe('other');
  });
  it('a typed address becomes https; another scheme stays as typed, so the check can refuse it', () => {
    expect(webAddress(' rita.example.test ')).toBe('https://rita.example.test');
    expect(webAddress('http://rita.example.test')).toBe('http://rita.example.test');
    expect(webAddress('javascript:alert(1)')).toBe('javascript:alert(1)');
    expect(webAddress('')).toBe('');
  });
  it('makes safe call and map links', () => { expect(telHref('+1 (905) 555-0142')).toBe('tel:+19055550142'); expect(mapsHref('12 A & B')).toContain('12%20A%20%26%20B'); });
  it('shows quiet days as quiet, a whole first week, and at most 30 days', () => {
    const d = fillDays([{ day: '2027-01-08', scans: 3, enquiries: 1 }], '2027-01-10');
    expect(d).toHaveLength(7); expect(d.at(-1)).toEqual({ day: '2027-01-10', scans: 0, enquiries: 0 }); expect(d.find((x) => x.scans)?.day).toBe('2027-01-08');
    expect(fillDays([{ day: '2026-01-01', scans: 1, enquiries: 0 }], '2027-01-10')).toHaveLength(30);
    expect(fillDays([], '2027-01-10')).toEqual([]);
  });
  it('rounds the axis up and works out the return', () => {
    expect([1, 3, 7, 11, 21, 60].map(niceTop)).toEqual([1, 4, 10, 20, 40, 100]);
    expect(returnTimes({ earned_cents: 250000, paid_cents: 100000 })).toBe(2.5);
    expect(returnTimes({ earned_cents: null, paid_cents: 1 })).toBeNull(); expect(returnTimes({ earned_cents: 1, paid_cents: 0 })).toBeNull();
  });
  it('a scan code never holds a path', () => { expect(SCAN_CODE.test('abc2345')).toBe(true); expect(SCAN_CODE.test('../staf')).toBe(false); });
});

describe('waitlist: what is available instead', () => {
  const run = (id: string, date: string, open: number, taken: string[] = []) => ({ id, run_date: date, capacity: 10, open_slots: open, taken }) as SiteArea['runs'][number];
  const area = (slug: string, near: string[], runs: SiteArea['runs']) => ({ slug, name: slug, near, runs }) as unknown as SiteArea;
  const a = area('oakville', ['burlington', 'milton', 'halton'], [run('1', '2027-01-15', 0), run('2', '2027-02-15', 3, ['plumbing']), run('3', '2027-03-15', 3)]);
  const areas = [a, area('burlington', [], [run('4', '2027-01-15', 2, ['plumbing'])]), area('milton', [], [run('5', '2027-01-20', 2)])];
  it('offers the next available run here, then near areas with room, and skips the rest', () => {
    const o = otherOptions({ areas }, a, a.runs[0]!, 'plumbing');
    expect(o.here?.run.id).toBe('3'); expect(o.near.map((x) => x.run.id)).toEqual(['5']);
  });
  it('a held place is available for its holder only, and Other is never taken', () => {
    const hold = { run_id: '2', industry: 'plumbing' }, r = a.runs[1]!;
    expect(isTaken(r, 'plumbing')).toBe(true); expect(isTaken(r, 'plumbing', hold)).toBe(false); expect(isTaken({ ...r, taken: ['other'] }, 'other')).toBe(false);
    expect(isFull(a.runs[0]!)).toBe(true); expect(isFull(a.runs[0]!, { run_id: '1', industry: 'plumbing' })).toBe(false); expect(isFree(r, 'dental')).toBe(true);
  });
});

describe('phone app routes', () => {
  it('has each route with a limit, and staff writes ask for a staff token', () => {
    for (const [m, p, auth] of [['GET', `/results/${T}`, 'public'], ['POST', `/results/${T}/picture`, 'public'], ['GET', '/qr/abc2345/pdf', 'public'], ['GET', '/campaign/rita-plumbing', 'public'], ['POST', '/design/preview', 'public'], ['GET', '/request/start', 'public'],
      ['POST', `/waitlist/${T}/leave`, 'public'], ['POST', '/staff/results/0b4f8a00-0000-4000-8000-000000000001', 'staff'], ['POST', '/staff/results/0b4f8a00-0000-4000-8000-000000000001/picture', 'staff']] as const) expect(matchRoute(m, p)?.route.auth, `${m} ${p}`).toBe(auth);
    expect(RESULTS_ROUTES.every((r) => r.perMinute > 0 && r.perMinute <= 60)).toBe(true);
    expect(['results', 'booking_results', 'waitlist'].every((n) => STAFF_READS[n] === 'staff_read')).toBe(true);
  });
});
