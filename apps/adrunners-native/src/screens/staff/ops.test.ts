import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOpsApi, FILES, ledgerPath } from './ops/api.ts';
import { addMonths, blockingFirst, dollarsCents, mapProblem, monthName, NOTICE_TITLE, pathQuery, RUN_SHOW, runShown, settingKind, settingText, type PlanRun } from './ops/util.ts';
import { crawlerVerdict, healLines, healSections } from './ops/heal.ts';
import { agentName, agentState, SOURCE_WORDS, STATUS_WORDS, type AgentRole } from './ops/agents.ts';
import { slideLines } from './ops/deck.ts';
import { docLine, longDate } from './ops/investors.ts';

const site = (p: string): string => readFileSync(new URL(`../../../../../${p}`, import.meta.url).pathname, 'utf8');
const app = (p: string): string => readFileSync(new URL(`../../../${p}`, import.meta.url).pathname, 'utf8');

test('the ops API calls the staff ops routes', async () => {
  const calls: string[] = [];
  const api = createOpsApi({ get: async (p: string) => { calls.push(`GET ${p}`); return { ok: true, data: {} } as never; }, post: async (p: string, b?: unknown) => { calls.push(`POST ${p} ${JSON.stringify(b)}`); return { ok: true, data: {} } as never; } } as never);
  await api.ledger({ view: 'gl', from: '2026-01-01', account: '4000' }); await api.termsPublish('staff', 'x'); await api.dataCheckRemind('i'); await api.emailRules(); await api.emailRule('t', 'now');
  await api.agents(); await api.agentsAct({ action: 'cancel', id: 'q' }); await api.replyChannels(); await api.lens(); await api.heal(); await api.healAct({ what: 'toggle', id: 'p', enabled: true }); await api.deck(); await api.investors(); await api.investorsAct({ what: 'archive', item: 'a', archived: 'true' }); await api.investorVersion('v 1');
  assert.deepEqual(calls, ['GET /staff/ops/ledger?view=gl&from=2026-01-01&account=4000', 'POST /staff/ops/terms-publish {"audience":"staff","summary":"x"}', 'POST /staff/ops/data-check-remind {"id":"i","subject":"advertiser"}', 'GET /staff/ops/email-rules',
    'POST /staff/ops/email-rule {"template":"t","mode":"now"}', 'GET /staff/ops/agents', 'POST /staff/ops/agents-act {"action":"cancel","id":"q"}', 'GET /staff/ops/reply-channels', 'GET /staff/ops/lens', 'GET /staff/ops/heal', 'POST /staff/ops/heal-act {"what":"toggle","id":"p","enabled":true}', 'GET /staff/ops/deck', 'GET /staff/ops/investors',
    'POST /staff/ops/investors-act {"what":"archive","item":"a","archived":"true"}', 'GET /staff/ops/investor-version/v%201']);
  assert.equal(ledgerPath({}), '');
});

test('every API and file path is a route the server answers', () => {
  const routes = site('src/features/mobile/routes-staff-ops.ts');
  const paths = [...routes.matchAll(/path: '([^']+)'/g)].map((m) => m[1]!.replace(/:[a-z]+/g, '*'));
  const used = [FILES.ledgerExport({ view: 'tb' }, 'csv'), FILES.disputeKit('d'), FILES.flyer('p'), FILES.artwork('a'), FILES.document('x'), '/staff/ops/artwork', '/staff/ops/area-map', '/staff/ops/investors-file', '/staff/ops/investors-act']
    .map((p) => p.split('?')[0]!.replace(/\/[^/]+\/(kit|flyer|file)$/, '/*/$1'));
  for (const u of used) assert.ok(paths.some((p) => p === u || new RegExp(`^${p.replace(/\*/g, '[^/]+')}$`).test(u)), u);
  assert.match(FILES.ledgerExport({ view: 'pl', from: '2026-01-01' }, 'pdf'), /format=pdf/);
});

test('the site path query and money read as the site writes them', () => {
  assert.equal(pathQuery('/staff/bookings?status=booked', 'status'), 'booked');
  assert.equal(pathQuery('/staff/bookings', 'status'), '');
  assert.equal(pathQuery('/staff/bookings?status=%E0%A4%A', 'status'), '');
  assert.equal(dollarsCents(123456), '$1,234.56');
  assert.equal(dollarsCents(null), '');
  assert.equal(settingText([[2, 500]]), '[[2,500]]'); assert.equal(settingKind([[2, 500]]), 'object'); assert.equal(settingText([1000, 1500]), '1000, 1500'); assert.equal(settingText(null), '');
  assert.equal(settingKind(true), 'boolean'); assert.equal(settingKind(3), 'number'); assert.equal(settingKind('x'), 'string');
  assert.equal(settingKind([1000, 1500]), 'list');
});

test('the advertiser update titles match the site catalogue', () => {
  const src = site('src/emails/catalogue.ts');
  const block = /export const NOTICE_TITLE[^{]*\{([\s\S]*?)\n\};/.exec(src)![1]!;
  const site$ = Object.fromEntries([...block.matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(NOTICE_TITLE, site$);
});

test('an area map must be a PNG, JPEG or PDF up to 15 MB', () => {
  assert.equal(mapProblem('image/png', 1000), null);
  assert.match(mapProblem('image/gif', 10)!, /not accepted/);
  assert.match(mapProblem('application/pdf', 16 * 1024 * 1024)!, /15 MB/);
});

test('blocking details come first', () => {
  const rows = [{ id: 'a', issues: [{ severity: 'warning' }] }, { id: 'b', issues: [{ severity: 'blocking' }] }];
  assert.deepEqual(blockingFirst(rows).map((r) => r.id), ['b', 'a']);
});

test('the Agents screen says the same words as the site page', () => {
  const r = { enabled: false, has_key: true, academy: { sections: 4, passed: 4, trained: true } };
  assert.equal(agentState({ ...r, has_key: false }), 'Off: its key is not made yet');
  assert.equal(agentState({ ...r, academy: { sections: 4, passed: 1, trained: false } }), 'Off: 1 of 4 academy sections passed');
  assert.equal(agentState({ ...r, enabled: true, academy: { sections: 4, passed: 1, trained: false } }), 'Paused: it must pass its academy again');
  assert.equal(agentState(r), 'Off: ready to switch on'); assert.equal(agentState({ ...r, enabled: true }), 'On');
  const gordon = { role: 'ops', label: 'Operations', name: 'Gordon' } as AgentRole, roles = [{ ...gordon, desks: [gordon, { role: 'admin', label: 'Admin' } as AgentRole] }, { role: 'sales', label: 'Sales' } as AgentRole];
  assert.deepEqual(['ops', 'admin', 'sales', 'gone'].map((x) => agentName(roles, x)), ['Gordon', 'Gordon, Admin desk', 'Sales', 'gone']);
  assert.equal(STATUS_WORDS.handed_back, 'Needs a person'); assert.equal(SOURCE_WORDS.inbox, 'Someone waited for an answer');
});

test('self-healing sections and the crawler line match the kit', async () => {
  const kit = await import('@almash/kit/heal');
  const incidents = [{ status: 'escalated' }, { status: 'open' }, { status: 'healing' }, { status: 'healed' }] as never[];
  assert.deepEqual(healSections({ incidents } as never), kit.healSections({ incidents } as never));
  for (const c of [{ day: [] }, { day: [{ hits: 5, e5xx: 0, slow: 0 }] }, { day: [{ hits: 5, e5xx: 1, slow: 2 }] }]) assert.equal(crawlerVerdict(c), kit.crawlerVerdict(c as never));
  assert.deepEqual(healLines({ tried: [] }), ['Nothing tried yet.']);
  assert.deepEqual(healLines({ tried: [{ at: 'T', action: 'a', playbook: null, result: 'ok', verified: false }] }), ['T: a (did not clear)']);
});

test('deck slides read as the kit shows them', () => {
  const ups = [{ id: '1', title: 'R1', date: '2026-11-01', summary: 's', points: [] }, { id: '2', title: 'R2', date: null, summary: 't', points: [] }];
  assert.deepEqual(slideLines({ kind: 'updates', title: 'U', count: 1 }, ups), [{ text: 'R1 (2026-11-01): s' }]);
  assert.deepEqual(slideLines({ kind: 'updates', title: 'U' }, []), [{ text: 'No release notes yet.' }]);
  assert.deepEqual(slideLines({ kind: 'figures', title: 'F', figures: [{ label: 'a', value: '1', source: 'x' }] }, []), [{ text: 'a: 1', sub: 'Source: x' }]);
  assert.deepEqual(slideLines({ kind: 'title', title: 'T' }, []), []);
});

test('investor dates and version lines read as the kit writes them', () => {
  const kit = app('node_modules/@almash/kit/src/investor/library.ts');
  assert.ok(kit.includes('`Version ${i.version}, updated ${longDate(i.updated_on)}`'));
  assert.equal(longDate('2026-11-24'), 'November 24, 2026');
  assert.equal(longDate('nope'), '');
  assert.equal(docLine({ version: 2, updated_on: '2026-11-24' }), 'Version 2, updated November 24, 2026');
});

test('every staff-ops route has a screen, and every screen is registered', () => {
  const parity = JSON.parse(app('parity/staff-ops.json')) as Record<string, string>;
  const areas = app('AREAS.md');
  const mine = /## staff-ops \(\d+\)\n([\s\S]*?)(\n## |$)/.exec(areas)![1]!.split('\n').map((l) => l.replace(/^- /, '').trim()).filter(Boolean);
  assert.equal(mine.length, 34);
  for (const r of mine) assert.ok(parity[r] && !parity[r]!.startsWith('none'), r);
  const index = app('src/screens/staff/ops/index.ts');
  for (const s of new Set(Object.values(parity))) { assert.ok(index.includes(`import { ${s} } from './${s}'`), s); assert.ok(app(`src/screens/staff/ops/${s}.tsx`).includes(`export function ${s}(`), s); }
});

test('no long dashes in the ops screens', () => {
  for (const f of ['api.ts', 'util.ts', 'heal.ts', 'deck.ts', 'investors.ts', 'agents.ts', 'StaffAgents.tsx', 'native.ts', 'parts.tsx', 'StaffBooking.tsx', 'StaffSettings.tsx', 'StaffAccounting.tsx']) assert.ok(!new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`).test(app(`src/screens/staff/ops/${f}`)), f);
});

test('the run calendar filters and months match the site', () => {
  const r = (o: Partial<PlanRun>): PlanRun => ({ id: 'r', area_id: 'a', area: 'Oakville', run_date: '2027-01-15', status: 'planned', capacity: 8, booked: 2, asked: 0, fill: 'filling', fill_word: 'Filling', open_proofs: 0, print: null, ...o });
  assert.equal(runShown(r({}), ''), true); assert.equal(runShown(r({}), 'open'), true); assert.equal(runShown(r({ booked: 8 }), 'open'), false); assert.equal(runShown(r({ booked: 8 }), 'full'), true);
  assert.equal(runShown(r({ open_proofs: 1 }), 'proofs'), true); assert.equal(runShown(r({ print: { status: 'sent', late: false } }), 'print'), true); assert.equal(runShown(r({ print: { status: 'received', late: false } }), 'print'), false);
  assert.equal(addMonths('2026-12', 1), '2027-01'); assert.equal(addMonths('2027-01', -6), '2026-07'); assert.equal(monthName('2027-01'), 'January 2027');
  const view = site('src/features/staff/runs-view.ts');
  for (const [k, w] of RUN_SHOW) assert.ok(view.includes(`['${k}', '${w}']`), `filter ${k} drifted from the site`);
  assert.equal(FILES.printPhoto('x y'), '/staff/ops/print/x%20y/photo');
});
