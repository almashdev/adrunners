import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSalesApi } from './sales/salesApi.ts';
import { CHAT_FILTERS, CHANNEL, COVERAGE, HOT, INCIDENT_KIND, LEAD_KIND, REVIEW_WORD, UNANSWERED_WHAT, bpsPct, chatButtons, findEl, kidsOf, menuHas, monthLabel,
  nextMonthFirst, notifyBody, notifyStart, parseHtml, postButtons, queryOf, scenesText, sortUnanswered, styleOf, textOf, timeOk, unansweredAction, waitWords, type NotifyView } from './sales/sales.ts';

const site = (p: string): string => readFileSync(new URL(`../../../../../${p}`, import.meta.url).pathname, 'utf8');
const kit = (f: string): string => readFileSync(new URL(`../../../node_modules/@almash/kit/src/learn/${f}`, import.meta.url).pathname, 'utf8');

test('words copied from the site pages still match them', () => {
  const leads = site('src/app/staff/leads/page.tsx');
  for (const [k, v] of Object.entries(LEAD_KIND)) assert.ok(leads.includes(`${k}: '${v}'`), `lead kind ${k}`);
  const inc = site('src/app/staff/incidents/page.tsx');
  for (const [k, v] of Object.entries(INCIDENT_KIND)) assert.ok(inc.includes(`${k}: '${v}'`), `incident kind ${k}`);
  const rev = site('src/app/staff/reviews/page.tsx');
  for (const [k, v] of Object.entries(REVIEW_WORD)) assert.ok(rev.includes(`${k}: '${v}'`), `review ${k}`);
  const soc = site('src/app/staff/social/page.tsx');
  for (const [k, v] of Object.entries(CHANNEL)) assert.ok(soc.includes(`${k}: '${v}'`), `channel ${k}`);
  const un = site('src/app/staff/unanswered/page.tsx');
  assert.ok(un.includes(`lead: '${UNANSWERED_WHAT.lead}', text: '${UNANSWERED_WHAT.text}', missed_call: '${UNANSWERED_WHAT.missed_call}', chat: '${UNANSWERED_WHAT.chat}'`));
  const seo = site('src/app/staff/seo/page.tsx');
  for (const [k, v] of Object.entries(COVERAGE)) assert.ok(seo.includes(`${k}: '${v}'`), `coverage ${k}`);
  const vis = site('src/app/staff/visitors/page.tsx');
  assert.ok(vis.includes(`new Set([${[...HOT].map((h) => `'${h}'`).join(', ')}])`));
});

test('the unanswered desk sorts and words as the site does', () => {
  const model = site('src/features/unanswered/model.ts');
  assert.ok(/chat'\s*\?\s*0|chat.*0/.test(model));
  const rows = sortUnanswered([{ kind: 'lead', waiting_since: '2026-12-01T10:00:00Z' }, { kind: 'text', waiting_since: '2026-12-01T09:00:00Z' }, { kind: 'chat', waiting_since: '2026-12-01T11:00:00Z' }, { kind: 'missed_call', waiting_since: '2026-12-01T12:00:00Z' }]);
  assert.deepEqual(rows.map((r) => r.kind), ['chat', 'missed_call', 'text', 'lead']);
  assert.equal(waitWords(5), '5 min'); assert.equal(waitWords(125), '2 h 5 min'); assert.equal(waitWords(1500), '1 d 1 h');
  assert.equal(unansweredAction('lead'), 'Open'); assert.equal(unansweredAction('text'), 'Reply'); assert.equal(unansweredAction('chat'), 'Reply'); assert.equal(unansweredAction('missed_call'), 'Call back');
});

test('the content calendar buttons and months', () => {
  assert.deepEqual(postButtons('draft'), { approve: true, posted: false, reject: true });
  assert.deepEqual(postButtons('approved'), { approve: false, posted: true, reject: true });
  assert.deepEqual(postButtons('rejected'), { approve: true, posted: false, reject: false });
  assert.deepEqual(postButtons('posted'), { approve: false, posted: false, reject: false });
  assert.equal(nextMonthFirst(new Date('2026-12-11T12:00:00Z')), '2027-01-01');
  assert.equal(nextMonthFirst(new Date('2026-03-31T23:00:00Z')), '2026-04-01');
  assert.equal(monthLabel('2026-12-01'), 'December 2026');
});

test('chat: filters, buttons and the site paths it reads', () => {
  assert.deepEqual(CHAT_FILTERS.map((f) => f[0]), ['open', 'waiting', 'mine', 'closed']);
  assert.deepEqual(chatButtons('waiting'), [['take', 'Take this chat'], ['close', 'Close']]);
  assert.deepEqual(chatButtons('human'), [['release', 'Hand back'], ['close', 'Close']]);
  assert.deepEqual(chatButtons('closed'), [['reopen', 'Reopen']]);
});

test('paths: the query and the role menu', () => {
  assert.deepEqual(queryOf('/staff/phone?thread=abc&to=%2B15550100'), { thread: 'abc', to: '+15550100' });
  assert.deepEqual(queryOf('/staff/leads'), {});
  assert.equal(menuHas({ nav: [{ href: '/staff/leads', label: 'Leads' }] }, '/staff/leads?id=1'), true);
  assert.equal(menuHas({ nav: [{ href: '/staff/leads', label: 'Leads' }] }, '/staff/seo'), false);
});

test('email choices: the body the site form would send', () => {
  const view: NotifyView = { audience: 'staff', profile: { cadence: 'daily', quiet_on: true, quiet_from: 1320, quiet_until: 420 },
    topics: [{ topic: 'money', label: 'Money', hint: '', locked: true, channels: ['email'], on: { email: true } }, { topic: 'digest', label: 'Digest', hint: '', locked: false, channels: ['email', 'push'], on: { email: true, push: false } }] };
  const on = notifyStart(view);
  assert.deepEqual(on, { money_email: true, digest_email: true, digest_push: false });
  assert.deepEqual(notifyBody(view, on, 'daily', true, '22:00', '07:00'), { cadence: 'daily', quiet_from: '22:00', quiet_until: '07:00', quiet_on: 'on', t_digest_email: 'on' });
  assert.equal(timeOk('22:00'), true); assert.equal(timeOk('25:00'), false);
  assert.ok(site('src/features/choices/NotifyChoices.tsx').includes('name={`t_${t.topic}_${c}`}'));
});

test('the guide HTML is read into a tree and unsafe markup is only text', () => {
  const t = parseHtml('<section class="gd-task" id="a"><h2 class="gd-h2">Start &amp; go</h2><p class="gd-p">Press <b class="gd-ui">Save</b> &lt;now&gt;</p><img src="/x.png" alt="y" width="10" height="5"></section>');
  const sec = t[0]!;
  assert.equal(textOf(kidsOf(sec, 'h2')[0]!), 'Start & go');
  assert.equal(textOf(kidsOf(sec, 'p')[0]!), 'Press Save <now>');
  assert.equal(findEl(sec, 'img')?.attrs.alt, 'y');
  assert.deepEqual(styleOf('left:10%;top:5.5%;background:url(x)'), { left: '10%', top: '5.5%' });
  assert.deepEqual(parseHtml('a < b'), [{ text: 'a ' }, { text: '<' }, { text: ' b' }]);
});

test('academy: the percent and the scene text match the kit', () => {
  // node cannot load the kit's TypeScript, so the kit's own lines are read as text and must still hold the same code
  assert.ok(kit('types.ts').includes('`${Math.round(bps / 100)}%`'));
  assert.ok(kit('store.ts').includes("scenes.map((s) => [s.caption, ...(s.points ?? []).map((p) => `- ${p}`), ...(s.say ? [`Say: ${s.say}`] : [])].join('\\n')).join('\\n\\n')"));
  assert.equal(bpsPct(8000), '80%'); assert.equal(bpsPct(null), '');
  assert.equal(scenesText([{ caption: 'One', points: ['a', 'b'], say: 'Hi' }, { caption: 'Two' }]), 'One\n- a\n- b\nSay: Hi\n\nTwo');
});

test('the sales API sends what the server routes read', async () => {
  const calls: Array<[string, string, unknown]> = [];
  const ok = (async (m: string, p: string, b?: unknown) => { calls.push([m, p, b]); return { ok: true as const, data: {} as never }; });
  const api = createSalesApi({ get: ((p: string) => ok('GET', p)) as never, post: ((p: string, b?: unknown) => ok('POST', p, b)) as never });
  await api.chat({ action: 'reply', id: 'x', body: 'Hello' }); await api.call('lead', 'id'); await api.calls(); await api.gate(); await api.guide(); await api.academy();
  await api.section('a b'); await api.quiz('s', [1, 2]); await api.seen('l'); await api.setup(); await api.saveSetup({ op: 'settings', pass_pct: '80', gate: true });
  assert.deepEqual(calls.map((c) => `${c[0]} ${c[1]}`), ['POST /staff/chat', 'POST /staff/call', 'GET /staff/calls', 'GET /staff/gate', 'GET /staff/guide', 'GET /staff/academy',
    'GET /staff/academy/a%20b', 'POST /staff/academy/quiz', 'POST /staff/academy/seen', 'GET /staff/academy-setup', 'POST /staff/academy-setup']);
  assert.deepEqual(calls[7]![2], { slug: 's', answers: [1, 2] });
});
