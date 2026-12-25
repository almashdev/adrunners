// The site the app reads in the Simulator check of its widgets (REQ-120; .github/workflows/widget-shots.yml, and almashdev/almash
// scripts/native-widgets.mjs says what is exported here). Made-up people only. The words come from the real site code,
// src/features/mobile/glance-view.ts, so the pictures show what a person would see. One distributor link stands for everyone: the
// widget and the card draw what the site answers, whoever's day it is.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { glanceView } from '../../../src/features/mobile/glance-view.ts';

const saved = (n) => JSON.parse(readFileSync(new URL(`saved-${n}.json`, import.meta.url), 'utf8'));
const site = saved('site'), portals = saved('portals');
const ROUTES = portals[Object.keys(portals).find((k) => k.startsWith('/partner/routes '))];
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
const day = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
const route = (n, status, doors, from, since = null) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, status, doors, from: day(from), to: day(from + 2), since });
const DAYS = {
  'distributor-walking': () => ({ kind: 'distributor', today: day(0), routes: [route(1, 'started', 900, 0, ago(42)), route(2, 'offered', 1200, 1), route(3, 'accepted', 800, 3)] }),
  'distributor-offer': () => ({ kind: 'distributor', today: day(0), routes: [route(2, 'offered', 1200, 1), route(3, 'accepted', 800, 3)] }),
  advertiser: () => ({ kind: 'advertiser', drops: [{ number: 'AR-10004', day: day(0), out: true }], walking: [{ run: route(1).id, day: day(0), since: ago(65) }], quotes: [{ number: 'AR-10007', ends: null }], proofs: ['AR-10005'], artwork: [] }),
  admin: () => ({ kind: 'staff', role: 'admin', next: day(6), out: 0, late: 1, requests: 3, approvals: 2, todos: 5 }),
  nothing: () => ({ kind: 'distributor', today: day(0), routes: [] })
};
export const signIn = `my-routes/${'a'.repeat(63)}1`;
export const menu = 'My routes|Contact us';
export const people = [
  { who: 'distributor-walking', home: 'On a route|Route in progress', live: 'Route in progress' },
  { who: 'distributor-offer', home: 'New route offer|Next route', live: null },
  { who: 'advertiser', home: 'Out now|Quote ready', live: 'Your drop is on' },
  { who: 'admin', home: 'Next run|New slot requests', live: null },
  { who: 'nothing', home: 'All clear', live: null }
];

export async function serve(port) {
  let who = people[0].who;
  const answer = (path) => {
    if (path === '/partner/routes') return ROUTES;
    if (path !== '/partner/glance') return site[path] ?? null;
    const v = glanceView(DAYS[who]());
    if (v.refused.length) console.log(`::error::${who}: ${v.refused.join('; ')}`);
    return { ok: true, data: { view: v.view, showing: null, seen: [] } };
  };
  const server = createServer(async (q, a) => {
    let body = ''; for await (const c of q) body += c;
    const path = q.url.replace('/api/m/v1', '');
    if (path === '/api/client-error') { console.log(`::error::the app reported ${body.slice(0, 1500)}`); a.end('{}'); return; }
    const r = answer(path);
    console.log(`${q.method} ${path.slice(0, 80)}${r ? '' : ' (no saved answer)'}`);
    a.writeHead(r ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(r ?? { ok: false, code: 'not_found', error: 'That page was not found.' }));
  });
  await new Promise((r) => { server.listen(port, r); });
  return { port: server.address().port, show: (w) => { who = w; }, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
