import { describe, expect, it } from 'vitest';
import type { PlanData } from '@almash/kit/plans/model';
import { cnameTarget, CARDS_OFF, cardsNote, foreignHost, pageCards, pageChoices, pageMetaOf, planScreen } from '@/features/staff-pages/model';
import { MOBILE_ROUTES } from '@/features/mobile/contract';
import { PAGES_ROUTES, readPageSave } from '@/features/mobile/routes-pages';
import { STAFF_READS } from '@/features/mobile/routes-staff';
import { formStamp, stampOk } from '@/server/staff-pages';

const run = (id: string, run_date: string, open_slots: number) => ({ id, run_date, open_slots });
const site = { areas: [{ slug: 'oakville', name: 'Oakville', households: 1200, runs: [run('r2', '2027-03-01', 2), run('full', '2027-01-01', 0)] }, { slug: 'milton', name: 'Milton', households: 0, runs: [run('r1', '2027-02-01', 1)] }] } as never;
const free = { key: 'free', family: 'page', name: 'Free', blurb: '', price_cents: 0, period: 'month' as const, active: true, features: [], limits: { items: 10 } };
const pro = { ...free, key: 'pro', name: 'Pro', price_cents: 1500, features: ['own_domain', 'no_badge'], limits: { items: null } };
const plan: PlanData = { on: true, currency: 'cad', grace_days: 7, plans: [free, pro], current: 'free', subscription: null, card: null, receipts: [] };
const sub = { plan: 'pro', status: 'active' as const, source: 'card' as const, price_cents: 1500, period: 'month' as const, period_end: '2027-02-01T12:00:00Z', cancel_at_period_end: false, grace_until: null, paying: false, live: true };

describe('staff pages (0088)', () => {
  it('offers areas, then runs with an open slot by date, and shows them in the order picked', () => {
    expect(pageChoices(site).map((c) => c.id)).toEqual(['area:oakville', 'area:milton', 'run:r1', 'run:r2']);
    const cards = pageCards(site, ['run:r2', 'run:full', 'area:milton'], 'https://x.test', 'sky');
    expect(cards.map((c) => [c.id, c.href, c.note])).toEqual([['run:r2', 'https://x.test/request?area=oakville&run=r2&via=sky', '2 open slots'], ['area:milton', 'https://x.test/areas/milton?via=sky', null]]);
  });
  it('never takes this site or an inside name for a person\'s domain', () => {
    const ours = ['adrunners.ca', 'staging.example.test'];
    for (const h of ['adrunners.ca', 'www.adrunners.ca:443', 'ADRUNNERS.CA.', 'sites.adrunners.ca', 'staging.example.test', 'localhost:3000', '127.0.0.1', '[::1]:3000', 'web.internal', 'app', '', null]) expect(foreignHost(h, ours), String(h)).toBeNull();
    expect(foreignHost('WWW.Sky.example:443', ours)).toBe('www.sky.example');
    expect(foreignHost('notadrunners.ca', ours)).toBe('notadrunners.ca');
  });
  it('writes a title and a description of the right length', () => {
    for (const p of [{ name: 'Sky Sales', headline: null, bio: null }, { name: 'Sky', headline: 'Door hangers in Oakville and Milton', bio: 'word '.repeat(200) }]) {
      const m = pageMetaOf(p);
      expect(m.title.length).toBeGreaterThanOrEqual(20); expect(m.title.length).toBeLessThanOrEqual(60);
      expect(m.description.length).toBeGreaterThanOrEqual(70); expect(m.description.length).toBeLessThanOrEqual(160);
    }
  });
  it('a form from an own domain counts between 3 seconds and 12 hours, for its own page only', () => {
    const v = formStamp('sky', 1_800_000_000_000), at = (ms: number, h = 'sky') => stampOk(h, v, 1_800_000_000_000 + ms);
    expect([at(1000), at(4000), at(13 * 3600_000), at(4000, 'other'), stampOk('sky', '', 1), stampOk('sky', `${v}x`, 1_800_000_004_000)]).toEqual([false, true, false, false, false, false]);
  });
  it('with cards off nothing that needs a card has a button, and the page says why', () => {
    expect(planScreen(plan, true).cards.map((c) => [c.key, c.price, c.action])).toEqual([['free', '$0', null], ['pro', '$15', 'choose']]);
    const off = planScreen(plan, false);
    expect(off.cards_off).toBe(CARDS_OFF); expect(off.cards.every((c) => c.button === null)).toBe(true);
    const due = { ...plan, current: 'pro', subscription: { ...sub, status: 'past_due' as const, grace_until: '2027-02-08T12:00:00Z' } };
    expect(planScreen(due, true).cards[1]!.action).toBe('pay'); expect(planScreen(due, false).cards[1]!.action).toBeNull(); expect(planScreen(due, false).cards_off).toContain('grace');
    const on = { ...plan, current: 'pro', subscription: sub };
    expect(cardsNote(on, false)).toBeNull(); expect(planScreen(on, false).cards[0]!.action).toBe('cancel');
  });
  it('names where an own domain points only when we have an address', () => {
    expect(cnameTarget('https://www.ads.example.test:8080/x')).toBe('sites.ads.example.test');
    expect(cnameTarget(null)).toBe('We show it here when our own web address is ready');
  });
  it('the app has a route for each part, and a page is read with its longest texts', () => {
    for (const r of PAGES_ROUTES) { expect(MOBILE_ROUTES).toContain(r); expect(r.auth).toBe(r.path.startsWith('/staff/') ? 'staff' : 'public'); }
    expect(STAFF_READS.staff_pages).toBe('admin_read');
    expect(readPageSave({ name: 'x'.repeat(300), items: ['area:a', 4, 'y'.repeat(90)], bio: 5 })).toEqual({ name: 'x'.repeat(200), handle: '', headline: '', bio: '', items: ['area:a'] });
  });
});
