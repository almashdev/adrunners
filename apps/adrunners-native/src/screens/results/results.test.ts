import test from 'node:test';
import assert from 'node:assert/strict';
import { designToken, fillDays, isFull, isTaken, onColour, otherOptions, resultsApi, returnTimes, startDesign, withPictures } from './model.ts';

const T = 'a'.repeat(64);
test('the api builds the routes the server lists', async () => {
  const calls: string[] = [], c = { get: async (p: string) => { calls.push(`GET ${p}`); return { ok: true as const, data: {} as never }; }, post: async (p: string) => { calls.push(`POST ${p}`); return { ok: true as const, data: {} as never }; } }, a = resultsApi(c as never);
  await a.results(T); await a.change(T, 'tracking', {}); await a.page('../staff'); await a.leave(T); await a.start(undefined, T);
  assert.deepEqual(calls, [`GET /results/${T}`, `POST /results/${T}`, 'GET /campaign/..%2Fstaff', `POST /waitlist/${T}/leave`, `GET /request/start?again=${T}`]);
});
test('a design link carries its request from the app or the website', () => {
  assert.equal(designToken(`/design?request=${T}`), T); assert.equal(designToken(`/design#request=${T}`), T); assert.equal(designToken('/design'), ''); assert.equal(designToken('/design?request=abc'), '');
});
test('what is available instead: here first, then near areas with room', () => {
  const run = (id: string, run_date: string, open_slots: number, taken: string[] = []) => ({ id, run_date, open_slots, taken });
  const a = { slug: 'a', name: 'A', near: ['b', 'c'], runs: [run('1', '2027-01-01', 0), run('2', '2027-02-01', 1)] }, b = { slug: 'b', name: 'B', runs: [run('3', '2027-01-01', 1, ['dental'])] }, c = { slug: 'c', name: 'C', runs: [run('4', '2027-01-01', 1)] };
  assert.deepEqual(otherOptions([a, b, c], a, a.runs[0]!, 'dental').map((x) => [x.run.id, x.here]), [['2', true], ['4', false]]);
  assert.equal(isTaken(b.runs[0]!, 'dental', { run_id: '3', industry: 'dental' }), false); assert.equal(isFull(a.runs[0]!, { run_id: '1', industry: 'x' }), false);
});
test('days without holes, the return and letters on a colour', () => {
  assert.equal(fillDays([{ day: '2027-01-08', scans: 1, enquiries: 0 }], '2027-01-10').length, 7);
  assert.equal(returnTimes({ earned_cents: 300, paid_cents: 200 }), 1.5);
  assert.equal(onColour('#FFFFFF'), '#111111'); assert.equal(onColour('#125C8C'), '#FFFFFF');
});
test('a start keeps what was typed, and pictures go into the server drawing', () => {
  const t = { id: 'dental', label: 'Dental', style: 'band', face: 'modern', main: '#0A6C8F', accent: '#A8E6CF', headline: 'Hi', points: ['x'] }, d = startDesign(t, { business: 'Rita', headline: 'Old' });
  assert.equal(d.business, 'Rita'); assert.equal(d.headline, 'Hi'); assert.equal(d.industry, 'dental');
  assert.equal(withPictures('<image href="pic:logo"/><image href="pic:photo"/>', { logo: { w: 1, h: 1, data: 'data:x' } }), '<image href="data:x"/><image href="pic:photo"/>');
});
