import { describe, expect, it } from 'vitest';
import { bookingNext, bookingSteps, suggestedPrice, type BookingFacts } from '@/features/staff/booking-next';
import { age, compare, deskActions, deskLead, deskQueues, heatWord, type DeskItem } from '@/features/staff/desk-view';
import { navFor } from '@/features/staff/nav';
import { orderNext, type PrintOrder } from '@/features/staff/print-view';
import { addMonths, fillOf, filterRuns, monthName, monthsFrom, openProofs, readyFor, runNext, type PlanRun, type RunFacts } from '@/features/staff/runs-view';
import { priceCents, printStep } from '@/features/print/copy';
import { printView } from '@/features/mobile/partner-views';
import { appUrl, deskView, staffView } from '@/features/mobile/staff-view';
import { rateCard } from '@/lib/pricing';
import type { SiteData } from '@/lib/site-types';

const site: SiteData = { settings: { dist_base_cents_per_door: 8 }, slot_types: [], industries: [], rates: [{ kind: 'freq_mult', key: 'One-Time', value: 1 }],
  areas: [{ slug: 'oakville', name: 'Oakville', icon: null, headline: '', intro: '', meta_title: '', meta_description: '', dist_mult: 1.05, households: null, updated_at: '', runs: [], near: [], map: null }] };

type Over = Partial<Omit<BookingFacts, 'money'>> & { money?: Partial<BookingFacts['money']> };
const PRINT = { tab: 'Bundle Both', distQuantity: 2500, areas: ['Oakville'], frequency: 'One-Time' };
const booking = (o: Over = {}): BookingFacts => ({ id: 'b', status: 'requested', created_at: '2026-12-01T10:00:00Z', run_id: 'r', run_date: '2027-01-15', artwork_status: 'missing', area: 'Oakville', industry_id: 'dental', quantity: 2500, estimate_cents: 43700,
  config: { tab: 'Distribution', distQuantity: 2500, areas: ['Oakville'], frequency: 'One-Time' }, next: [], history: [], ...o,
  money: { quote_cents: null, quote_expires_at: null, paid_cents: 0, balance_cents: 0, proof_status: 'none', changes: [], ...o.money } });
const now = new Date('2026-12-10T12:00:00Z');

describe('a slot booking', () => {
  it('has one next step at every point', () => {
    const next = (o: Over) => { const n = bookingNext(booking({ config: PRINT, ...o }), now); return [n.title, n.tab ?? n.to ?? n.url ?? null]; };
    expect(next({ run_id: null })).toEqual(['Pick the run', 'run']);
    expect(next({})).toEqual(['Send the quote', 'money']);
    expect(next({ status: 'quoted', money: { quote_expires_at: '2026-12-20T00:00:00Z' } })).toEqual(['Waiting for them to pay', 'money']);
    expect(next({ status: 'quoted', money: { quote_expires_at: '2026-12-02T00:00:00Z' } })).toEqual(['The quote expired', 'money']);
    expect(next({ status: 'quoted', money: { paid_cents: 100 } })).toEqual(['Collect the rest', 'money']);
    expect(next({ status: 'booked' })).toEqual(['Get the artwork', 'artwork']);
    expect(next({ status: 'booked', artwork_status: 'received' })).toEqual(['Send the proof', 'artwork']);
    expect(next({ status: 'booked', artwork_status: 'received', money: { proof_status: 'approved' } })).toEqual(['Approve the artwork', 'artwork_ok']);
    expect(next({ status: 'artwork_ok' })).toEqual(['Ready to print', '/staff/runs/r']);
    expect(next({ status: 'printed', run_status: 'out' })).toEqual(['Mark it as delivered', 'delivered']);
    expect(next({ status: 'delivered' })).toEqual(['Delivered', null]);
    expect(next({ status: 'booked', money: { changes: [{ status: 'waiting', what: 'Move' }] } })).toEqual(['Answer the change they asked for', 'run']);
  });
  it('asks a customer who brings printed pieces for the pieces, never for artwork', () => {
    expect(bookingNext(booking({ status: 'booked' }), now)).toMatchObject({ title: 'Take in their pieces', to: 'artwork_ok' });
    expect(bookingNext(booking({ status: 'artwork_ok' }), now)).toMatchObject({ title: 'Ready for the run' });
  });
  it('shows the steps reached and stops a cancelled one where it was', () => {
    const steps = bookingSteps(booking({ status: 'booked', history: [{ at: '2026-12-02T10:00:00Z', to: 'quoted' }, { at: '2026-12-03T10:00:00Z', to: 'booked' }] }));
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'now', 'next', 'next', 'next']);
    expect(steps[2]!.at).toBe('2026-12-03T10:00:00Z');
    expect(bookingSteps(booking({ status: 'cancelled', history: [{ at: '2026-12-02T10:00:00Z', to: 'quoted' }] })).map((s) => s.state)).toEqual(['done', 'done', 'next', 'next', 'next', 'next']);
  });
  it('takes the price from the rate card and the booking quantity, never from nothing', () => {
    const card = rateCard(site), p = suggestedPrice(card, booking())!;
    expect(p.cents).toBe(21000); // 2,500 doors at 8 cents, Oakville 1.05
    expect(p.basis).toBe('2,500 doors in Oakville, delivery only');
    expect(suggestedPrice(card, booking({ quantity: 5000 }))!.cents).toBeGreaterThan(p.cents);
    expect(suggestedPrice(card, booking({ quantity: null, config: {} }))).toBeNull();
  });
});

describe('runs', () => {
  const run = (o: Partial<PlanRun> = {}): PlanRun => ({ id: 'r', area_id: 'a', area: 'Oakville', run_date: '2027-01-15', status: 'planned', capacity: 8, booked: 0, asked: 0, ready: 0, print: null, ...o });
  it('knows how full a run is and filters', () => {
    expect([run(), run({ booked: 3 }), run({ booked: 8 }), run({ status: 'printing', booked: 8 })].map(fillOf)).toEqual(['empty', 'filling', 'full', 'printing']);
    expect(openProofs(run({ booked: 3, ready: 1 }))).toBe(2);
    const all = [run(), run({ id: 'f', booked: 8, ready: 8 }), run({ id: 'p', area_id: 'b', booked: 2 })];
    expect(filterRuns(all, { show: 'full' }).map((r) => r.id)).toEqual(['f']);
    expect(filterRuns([...all, run({ id: 'late', late: true })], { show: 'late' }).map((r) => r.id)).toEqual(['late']);
    expect(filterRuns(all, { show: 'proofs' }).map((r) => r.id)).toEqual(['p']);
    expect(filterRuns(all, { area: 'a', show: 'open' }).map((r) => r.id)).toEqual(['r']);
    expect(monthsFrom('2026-11', 3)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(addMonths('2027-01', -6)).toBe('2026-07');
    expect(monthName('2027-01')).toBe('January 2027');
  });
  it('offers print only when something is booked, and names the proofs that are missing', () => {
    const facts = (o: Partial<RunFacts>): RunFacts => ({ id: 'r', status: 'planned', capacity: 8, open_slots: 8, unready: [], print: null, ...o });
    expect(runNext(facts({})).title).toBe('Nothing is booked yet');
    expect(runNext(facts({ open_slots: 5, unready: ['AR-1', 'AR-2'] }))).toMatchObject({ title: '2 proofs to finish', detail: 'Not approved yet: AR-1, AR-2.', tab: 'slots' });
    expect(runNext(facts({ open_slots: 7, bookings: [{ status: 'requested' }] }))).toMatchObject({ title: 'Nothing is booked yet', tab: 'slots' });
    expect(runNext(facts({ open_slots: 5 }))).toMatchObject({ title: 'Order the prints', tab: 'print' });
    expect(runNext(facts({ status: 'skipped' })).to).toBe('planned');
    expect(runNext(facts({ status: 'printing' })).to).toBe('out');
  });
  it('a run goes out only when the list is done, and asks for missing delivery photos after', () => {
    const facts = (o: Partial<RunFacts>): RunFacts => ({ id: 'r', status: 'printing', capacity: 8, open_slots: 2, unready: [], print: null, ...o });
    const lines = [{ key: 'signed', label: 'Signed', done: true }, { key: 'prints', label: 'Prints', done: false, href: '/staff/print/x' }, { key: 'paid', label: 'Paid', done: false, optional: true }];
    expect(runNext(facts({ ready: lines }))).toEqual({ title: 'Not ready to go out', detail: 'The list below says what is missing.' });
    expect(runNext(facts({ ready: lines.filter((l) => l.key !== 'prints') })).to).toBe('out');
    expect(readyFor(lines, 'sales').map((l) => l.who)).toEqual([undefined, 'Operations', undefined]);
    expect(readyFor(lines, 'ops')).toEqual(lines);
    expect(runNext(facts({ status: 'out', photos: { missing: 1 } }))).toMatchObject({ title: '1 delivery photo is missing', tab: 'routes' });
    expect(runNext(facts({ status: 'done', photos: { missing: 3 } })).title).toBe('3 delivery photos are missing');
    expect(runNext(facts({ status: 'done', photos: { missing: 0 } })).title).toBe('This run is done');
  });
});

describe('a print order', () => {
  const order = (o: Partial<PrintOrder>) => ({ id: 'o', status: 'draft', supplier: 'Test Press', deliver_to: '1 Test Road', due_on: '2027-01-08', cost_cents: null, agreed_at: null, ready_on: null, late: false, tracking: null, ...o }) as PrintOrder;
  it('has one next step: send, agree, receive', () => {
    expect(orderNext(order({})).what).toBe('send');
    expect(orderNext(order({ status: 'sent' })).what).toBeUndefined();
    expect(orderNext(order({ status: 'accepted', cost_cents: 85000, ready_on: '2027-01-10' }))).toMatchObject({ title: 'Agree $850.00 before tax', what: 'agree' });
    expect(orderNext(order({ status: 'accepted', cost_cents: 85000, ready_on: '2027-01-10' })).detail).toContain('after the due date');
    expect(orderNext(order({ status: 'shipped', agreed_at: 'x', tracking: 'T1' }))).toMatchObject({ what: 'receive', detail: 'Tracking T1.' });
  });
  it('reads a price as whole cents and refuses anything else', () => {
    expect(['850', '850.5', '$1,850.50', '12,50', '$1,250'].map(priceCents)).toEqual([85000, 85050, 185050, 1250, 125000]); // a comma before two digits is a point, as on a French phone
    expect(['', '0', '-5', 'abc', '1.234', '1e5'].map(priceCents)).toEqual([null, null, null, null, null, null]);
  });
  it('the printer sees sizes and quantities; what the app gets has no money but the printer\'s own price', () => {
    const j = { number: 'PO-1', status: 'accepted', printer: 'Test Press', area: 'Oakville', paper: null, due_on: '2027-01-08', deliver_to: '1 Test Road', note: null, cost_cents: 85000, agreed: true, ready_on: '2027-01-07', printer_note: null, tracking: null, photo: false, cancel_reason: null, total: 2500, charges_hst: true,
      lines: [{ label: 'Maple Dental', size: '4x9', sides: 'Double Sided', colour: null, paper: null, quantity: 2500, file: 'f', file_type: 'application/pdf', file_bytes: 1048576 }] };
    expect(printStep(j)).toBe('print');
    const v = printView(j);
    expect(v).toMatchObject({ step: 'print', cancelled: false, price: '$850.00 before tax, agreed, ready Jan 7, 2027' });
    expect(v.lines[0]).toEqual({ label: 'Maple Dental', spec: '4x9, Double Sided', quantity: '2,500', file: 'f', file_name: 'Maple Dental.pdf', file_size: '1.0 MB' });
    expect(printView({ ...j, status: 'cancelled', cancel_reason: 'Run skipped.' })).toMatchObject({ cancelled: true, lead: 'This order is cancelled. Run skipped. Please do not print it.' });
  });
});

describe('the desk', () => {
  it('says how long something waited and how a number moved', () => {
    const t = Date.parse('2026-12-10T12:00:00Z');
    expect(['2026-12-10T11:59:50Z', '2026-12-10T11:00:00Z', '2026-12-08T18:00:00Z', '2026-12-05T12:00:00Z'].map((a) => age(a, t))).toEqual(['1 minute', '1 hour', '42 hours', '5 days']);
    expect(age(null)).toBeNull();
    const n = { key: 'k', label: 'Money', unit: 'cents' as const, url: '/', now: 5000, before: 9000 };
    expect(compare(n)).toEqual({ text: 'Down from $90.00', dir: 'down' });
    expect([70, 40, 5].map(heatWord)).toEqual(['Hot', 'Warm', 'Cool']);
  });
  it('opens with the queues of the role, each a page in its menu with the number the menu shows', () => {
    for (const role of ['admin', 'sales', 'ops', 'finance']) {
      const mine = navFor(role).map((n) => n.href), q = deskQueues(role, { '/staff/todos': 4, '/staff/leads': 2 });
      expect(q.length === 3 || q.length === 6, role).toBe(true);
      for (const x of [...q, ...deskActions(role)]) expect(mine, `${role} ${x.href}`).toContain(x.href);
      expect(q.find((x) => x.key === 'todos')?.n ?? 4).toBe(4);
      expect(deskActions(role)).toHaveLength(3);
    }
    expect(deskQueues('nobody', {})).toEqual([]);
  });
  it('says how much waits and how much of it is late', () => {
    const item = (late: boolean, more = 0): DeskItem => ({ kind: 'lead', title: 't', detail: null, url: '/', at: null, due: null, late, more });
    expect(deskLead({ next: [item(true), item(false, 2)], late: [] })).toBe('4 things need a person, 1 late. Most urgent first.');
    expect(deskLead({ next: [item(false)], late: [] })).toBe('1 thing needs a person. Most urgent first.');
    expect(deskLead({ next: [], late: [{ key: 'owing', n: 5, cents: 100 }, { key: 'bills', n: 1, cents: 100 }] })).toBe('6 late or not paid. The rest is up to date.');
    expect(deskLead({ next: [], late: [] })).toBe('Nothing is waiting for you.');
  });
  it('gives the app the same words and an address it can open', async () => {
    expect(appUrl('/staff/leads#lead-abc')).toBe('/staff/leads?id=abc');
    const d = deskView({ late: [], more: 0, runs: [], numbers: [], next: [{ kind: 'request', title: 'Answer AR-1', detail: 'Oakville', url: '/staff/bookings/1', at: '2026-12-10T11:00:00Z', due: null, late: false, more: 2 }] }, Date.parse('2026-12-10T12:00:00Z'));
    expect(d.next[0]).toMatchObject({ note: 'Waiting 1 hour. Oakville', more_label: '2 more like this in Slot requests', more_url: '/staff/bookings?status=requested' });
    expect(d).not.toHaveProperty('head');
    const own = deskView({ late: [{ key: 'owing', n: 2, cents: 90_00 }], more: 0, runs: [], numbers: [], next: [] }, Date.parse('2026-12-10T12:00:00Z'), { role: 'finance', counts: { '/staff/disputes': 1 } });
    expect(own.head).toMatchObject({ eyebrow: 'Thursday, December 10', lead: '2 late or not paid. The rest is up to date.', queues: [{ key: 'todos', n: 0 }, { key: 'disputes', n: 1, urgent: true }, { key: 'alerts', n: 0 }] });
    expect(own.late[0]).toMatchObject({ label: 'Slots not paid', url: '/staff/reconciliation#owing', text: '$90.00' });
    const card = async () => rateCard(site);
    expect(await staffView('booking', booking(), card)).toMatchObject({ next_step: { tab: 'money' }, suggested: { basis: '2,500 doors in Oakville, delivery only' } });
    expect(await staffView('booking', null, card)).toBeNull();
    expect(await staffView('leads', [{ id: 'l', heat: 80 }], card)).toEqual([{ id: 'l', heat: 80, heat_word: 'Hot' }]);
    expect(await staffView('todos', [{ id: 't' }], card)).toEqual([{ id: 't' }]);
  });
});
