import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lookOf, textProblem } from '@almash/kit/glance';
import { GLANCE_MIN_APP, glanceView, LOOK, VOCAB, type GlanceFacts } from '@/features/mobile/glance-view';
import { readGlanceCard, readGlancePhone } from '@/features/mobile/routes-glance';

// read as text: the phone app's own files are typed for React Native
const native = (f: string) => readFileSync(`apps/adrunners-native/${f}`, 'utf8');
const colours = (mode: string) => Object.fromEntries([...new RegExp(`${mode}: \\{([^}]+)\\}`).exec(native('src/palette.ts'))![1]!.matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]])) as never;
const NOW = Date.parse('2027-01-15T15:00:00Z'); // 10:00 a.m. in Toronto
const RUN = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
const view = (f: GlanceFacts) => { const r = glanceView(f, NOW); expect(r.refused).toEqual([]); return r.view; };
const adv = (o: Partial<Extract<GlanceFacts, { kind: 'advertiser' }>> = {}): GlanceFacts => ({ kind: 'advertiser', drops: [], walking: [], quotes: [], proofs: [], artwork: [], ...o });
const route = (status: string, o: Record<string, unknown> = {}) => ({ id: RUN, status, doors: 600, from: '2027-01-15', to: '2027-01-16', since: null, ...o });
const dist = (...routes: ReturnType<typeof route>[]): GlanceFacts => ({ kind: 'distributor', today: '2027-01-15', routes });

describe('what a phone shows outside the app (REQ-120)', () => {
  it('advertiser: a card with a clock while a route of the run is being walked, one for the day', () => {
    const v = view(adv({ drops: [{ number: 'AR-10004', day: '2027-01-15', out: true }], walking: [{ run: RUN, day: '2027-01-15', since: '2027-01-15T14:05:00Z' }] }));
    expect(v.live).toMatchObject([{ kind: 'drop', id: `${RUN}-20270115`, title: 'Your drop is on', short: 'Delivering', startsAt: '2027-01-15T14:05:00Z', path: '/account' }]);
    expect(v.board?.lead).toMatchObject({ value: 'Out now', label: 'Your run is out' });
  });
  it('advertiser: the next drop first, then what needs them; nothing at all is no board', () => {
    const v = view(adv({ drops: [{ number: 'AR-10004', day: '2027-02-15', out: false }], quotes: [{ number: 'AR-10007', ends: null }], proofs: ['AR-10005'], artwork: [{ number: 'AR-10006', due: '2027-01-16' }] }));
    expect(v.board?.lead).toMatchObject({ value: 'Mon, Feb 15', label: 'Next drop' });
    expect(v.board?.rows.map((r) => [r.title, r.note, r.time])).toEqual([['Quote ready', 'Slot AR-10007', ''], ['Proof to check', 'Slot AR-10005', ''], ['Artwork needed', 'Slot AR-10006', 'Tomorrow']]);
    expect(view(adv({ proofs: ['AR-1', 'AR-2'] })).board?.lead).toMatchObject({ value: '2', label: 'Proofs to check' });
    expect(view(adv()).board).toBeNull();
  });
  it('distributor: the route clock, a route sent back, an offer, the next one, a late one', () => {
    const v = view(dist(route('started', { since: '2027-01-15T14:00:00Z' }), route('offered')));
    expect(v.live).toMatchObject([{ kind: 'route', id: RUN, title: 'Route in progress', step: '600 doors', startsAt: '2027-01-15T14:00:00Z', path: '/my-routes' }]);
    expect(v.board?.lead).toMatchObject({ value: 'On a route', label: '600 doors' });
    expect(v.board?.rows.map((r) => [r.title, r.time])).toEqual([['Route in progress', ''], ['New route offer', 'Today']]);
    expect(view(dist(route('sent_back'))).board?.lead.value).toBe('Route sent back');
    expect(view(dist(route('accepted', { from: '2027-01-16' }))).board?.lead).toMatchObject({ value: 'Tomorrow', label: 'Next route' });
    expect(view(dist(route('accepted', { from: '2027-01-10', to: '2027-01-12' }))).board?.lead).toMatchObject({ value: 'Late', tone: 'bad' });
    expect(view(dist(route('accepted', { doors: 25000 }))).board?.rows[0]?.note).toBe('');
    expect(view(dist())).toMatchObject({ board: null, live: [] });
  });
  it('staff: the next run and what waits for this role, and never a card', () => {
    const f = (role: string, o = {}): GlanceFacts => ({ kind: 'staff', role, next: '2027-01-22', out: 0, late: 2, requests: 3, approvals: 1, todos: 7, ...o });
    expect(view(f('admin')).board?.rows.map((r) => [r.title, r.time])).toEqual([['Late routes', '2'], ['New slot requests', '3'], ['Waiting for approval', '1']]);
    expect(view(f('sales')).board?.rows.map((r) => r.title)).toEqual(['New slot requests', 'Waiting for approval', 'To dos']);
    expect(view(f('finance')).board?.rows.map((r) => r.title)).toEqual(['Waiting for approval', 'To dos']);
    expect(view(f('ops')).board?.lead).toMatchObject({ value: 'Fri, Jan 22', label: 'Next run' });
    expect(view(f('ops', { out: 2 })).board?.lead).toMatchObject({ value: 'Out now', label: '2 runs out now' });
    expect(view(f('ops', { next: null })).board?.lead).toMatchObject({ value: '7', label: 'To dos' });
    expect(view(f('ops')).live).toEqual([]);
  });
  it('Edit Widget offers each person only their own boards, and the corner says what needs somebody (kit 0.71)', () => {
    const names = (v: ReturnType<typeof view>) => (v.more ?? []).map((m) => m.name);
    const staff = (role: string, o = {}): GlanceFacts => ({ kind: 'staff', role, next: '2027-01-22', out: 0, late: 2, requests: 3, approvals: 1, todos: 7, ...o });
    expect(names(view(staff('admin')))).toEqual(['Runs', 'Waiting for you']);
    expect(names(view(staff('sales')))).toEqual(['Waiting for you']);
    expect(view(staff('admin')).board?.chip).toEqual({ text: '2 late', tone: 'bad' });
    expect(view(staff('sales')).board?.chip).toBeUndefined(); // late routes are for Operations and Admins
    const asks = view(staff('admin')).more![1]!.board, ops = view(staff('ops')).more![1]!.board;
    expect([asks.lead.value, asks.lead.label, ...asks.rows.map((r) => r.title)]).toEqual(['3', 'New slot requests', 'Waiting for approval', 'To dos']);
    expect([ops.lead.value, ops.lead.label, ...ops.rows.map((r) => r.title)]).toEqual(['7', 'To dos', 'Waiting for approval']);
    const mine = view(adv({ drops: [{ number: 'AR-10004', day: '2027-02-15', out: false }], proofs: ['AR-10005'] }));
    expect(names(mine)).toEqual(['Your drops', 'Waiting for you']); expect(mine.board?.chip).toEqual({ text: '1 to do', tone: 'warn' });
    expect(names(view(adv({ proofs: ['AR-1'] })))).toEqual([]);
    expect(view(dist(route('accepted', { from: '2027-01-10', to: '2027-01-12' }))).board?.chip?.text).toBe('1 late');
    expect(view(dist(route('accepted'))).board?.chip).toBeUndefined();
  });
  it('a number that is no request number never puts free words on a Lock Screen', () => {
    const r = glanceView(adv({ drops: [{ number: '12 Example Street', day: '2027-01-20', out: false }] }), NOW);
    expect(JSON.stringify(r.view)).not.toContain('Example'); expect(r.refused.length).toBeGreaterThan(0);
  });
  it('every phrase fits, the colours are the app\'s, the version is the app\'s', () => {
    for (const p of Object.values(VOCAB.phrases)) expect(textProblem(p.replace('{ref}', 'AR-10001').replace('{n}', '3'), VOCAB)).toBeNull();
    expect(LOOK).toEqual(lookOf({ name: 'AdRunners', light: colours('light'), dark: colours('dark') }, 'adrunners', 'megaphone.fill'));
    expect(JSON.parse(native('app.json')).expo.version).toBe(GLANCE_MIN_APP);
  });
  it('shows nothing to someone whose access ended', () => expect(view({ kind: 'none' })).toMatchObject({ board: null, live: [] }));
  it('reads only what a phone may say', () => {
    const phone = 'a'.repeat(40);
    expect(readGlancePhone({ phone, token: 'link', platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false })).toEqual({ token: phone, platform: 'ios', app: '1.1.0', start: 'ab'.repeat(20), draws: false });
    expect(readGlancePhone({ phone: 'short', app: 'x', start: 'zz', who: 'staff:1' })).toEqual({ token: null, platform: 'ios', app: null, start: null, draws: true });
    expect(readGlanceCard({ phone, over: 'swiped' })).toEqual({ token: phone, over: 'swiped' });
    expect(readGlanceCard({ phone, key: `route:${RUN}`, activity: 'x' })).toEqual({ token: phone, key: `route:${RUN}`, activity: 'x', live: null });
    expect(readGlanceCard({ phone, key: 'no', activity: 'x' })).toBeNull();
  });
});
