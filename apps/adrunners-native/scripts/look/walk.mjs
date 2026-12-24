// Walks every screen of every person through every window size, on one page each, so each step is also a fold: what was typed and the place
// on the page must stay. Looks for: sideways overflow, text over text, cut words, words outside Text, small targets, anything under the
// system's side bar, and errors. Then look at the pictures: a script does not see an ugly page.
//   PEOPLE=people.json OUT=dir [ONLY=regex] [ROLE=admin] [SIZES=duo-closed,duo-wide] [DARK=1] [TEXT=1.35] [LONG=1] node scripts/look/walk.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { DEVICES, SCREENS } from './screens.mjs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? import.meta.dirname}/x.js`)('playwright');
const BASE = process.env.BASE ?? 'http://127.0.0.1:3366', OUT = process.env.OUT ?? '/tmp/adrunners-look/shots', E = process.env;
const who = JSON.parse(fs.readFileSync(E.PEOPLE, 'utf8')), sizes = (E.SIZES ?? Object.keys(DEVICES).join()).split(',');
const list = SCREENS.filter(([r, p]) => (!E.ROLE || E.ROLE.split(',').includes(r)) && (!E.ONLY || new RegExp(E.ONLY).test(p)));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const faults = [], said = new Set();

function look({ side, dark }) {
  const out = [], W = innerWidth, seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const words = (e) => (e.getAttribute?.('aria-label') || e.textContent || e.placeholder || '').trim().slice(0, 40);
  const sideways = (e) => { for (let q = e.parentElement; q; q = q.parentElement) { const s = getComputedStyle(q); if (/(auto|scroll)/.test(s.overflowX) && q.scrollWidth > q.clientWidth + 1) return true; if (s.overflowX === 'hidden' && q.scrollWidth > q.clientWidth * 2) return true; } return false; };
  const box = (e) => { for (let q = e.parentElement; q; q = q.parentElement) if (/(auto|scroll)/.test(getComputedStyle(q).overflowY)) return q; return document.body; };
  const texts = [...document.querySelectorAll('[dir=auto]')].filter((e) => seen(e) && !e.parentElement.closest('[dir=auto]') && e.textContent.trim() && !e.closest('svg'));
  for (const e of texts) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.right > W + 1 && !sideways(e)) out.push(`OFF THE SIDE ${words(e)}`);
    if (r.right > W - side[1] + 1 && side[1] && !sideways(e)) out.push(`UNDER THE SIDE BAR ${words(e)}`);
    if (r.left < side[3] - 1 && side[3] && !sideways(e)) out.push(`UNDER THE LEFT EDGE ${words(e)}`);
    if (e.scrollWidth > e.clientWidth + 2 || (s.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 3)) out.push(`CUT ${words(e)}`);
    for (const y of [r.top + 3, (r.top + r.bottom) / 2, r.bottom - 3]) { const x = r.left + Math.min(12, r.width / 2), on = y > 0 && y < innerHeight && x > 0 && x < W && r.height > 8 ? document.elementFromPoint(x, y) : null; if (on && box(on) === box(e) && !on.contains(e) && !e.contains(on) && !sideways(e)) { out.push(`COVERED ${words(e)}`); break; } }
    const longest = Math.max(...e.textContent.split(/\s+/).map((w) => w.length)); if (r.width < 26 && longest > 5) out.push(`SQUEEZED ${words(e)}`);
  }
  const groups = new Map(); for (const e of texts) { const k = box(e); groups.set(k, [...(groups.get(k) ?? []), [e, e.getBoundingClientRect()]]); }
  for (const g of groups.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < Math.min(g.length, i + 60); j++) { const [a, x] = g[i], [b, y] = g[j]; const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 3 && h > 5) out.push(`OVER EACH OTHER ${words(a)} / ${words(b)}`); }
  for (const e of document.querySelectorAll('[role=button],[role=link],[role=tab],[role=radio],[role=checkbox],[role=switch],input,textarea,button')) {
    if (!seen(e) || getComputedStyle(e).display === 'inline' || e.closest('[aria-hidden=true]') || /^Go back|, back$/.test(e.getAttribute('aria-label') ?? '')) continue; // the browser's own back button: phones draw theirs
    const r = e.getBoundingClientRect(); if (e.type === 'checkbox' && e.closest('[role=switch],[class]')?.getBoundingClientRect().height >= 20) continue;
    if (r.height < 43.5 || r.width < 43.5) out.push(`SMALL ${Math.round(r.width)}x${Math.round(r.height)} ${words(e)}`);
    if (side[1] && r.right > W - side[1] + 1 && r.width < W * 0.9 && !sideways(e)) out.push(`BUTTON UNDER THE SIDE BAR ${words(e)}`);
  }
  const all = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT);
  while (all.nextNode()) { const p = all.currentNode.parentElement; if (all.currentNode.data.trim() && !p.closest('[dir],svg,textarea,select,style')) out.push(`OUTSIDE TEXT ${all.currentNode.data.slice(0, 40)}`); }
  const t = document.body.innerText; const odd = t.match(/.{0,20}(undefined|NaN|\[object|Invalid Date|This page did not open|could not be shown).{0,20}/); if (odd) out.push(`ODD WORDS ${odd[0]}`);
  if (document.documentElement.scrollWidth > W || document.body.scrollWidth > W + 1) out.push(`PAGE WIDER ${document.body.scrollWidth}`);
  void dark; return [...new Set(out)];
}
const main = () => { let best = null; for (const e of document.querySelectorAll('*')) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4 && e.clientWidth > 200 && (!best || e.scrollHeight - e.clientHeight >= best.scrollHeight - best.clientHeight)) best = e; } return best; };

async function one([role, path]) {
  const [w0, h0, s0] = DEVICES[sizes[0]];
  const ctx = await browser.newContext({ viewport: { width: w0, height: h0 }, deviceScaleFactor: Number(E.DPR ?? 1), colorScheme: E.DARK ? 'dark' : 'light', reducedMotion: 'reduce', hasTouch: true });
  await ctx.addInitScript(([r, w, text]) => {
    if (sessionStorage.set) return; sessionStorage.set = 1;
    const put = (k, v) => localStorage.setItem(`ss:adrunners.${k}`, v), staff = { admin: 'admin', sales: 'sales', operations: 'ops', finance: 'finance' }[r];
    localStorage.setItem('look:text', text);
    put('portal', staff ? `staff-${staff}` : { visitor: 'site' }[r] ?? r);
    if (staff) put('staff.token', w.t[r]);
    if (r === 'advertiser') put('token', w.member);
    if (r === 'investor') put('investor', w.investor);
    if (r === 'distributor') put('distributor', w.K);
    if (r === 'printer') put('printer', w.PO);
    if (r === 'referral') put('referral', w.R);
  }, [role, who, E.TEXT ?? '1']);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error' && !/BackHandler|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  const shape = async (name) => { const [width, height, [top, right, bottom, left]] = DEVICES[name]; await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left } }); await page.setViewportSize({ width, height }); };
  const url = path.replace(/\$(\w+)/g, (_, k) => (/^T\d$/.test(k) ? who.mine[k[1]][3] : /^B\d$/.test(k) ? who.mine[k[1]][0] : who[k] ?? 'x'));
  const label = `${role}${path.replace(/\$/g, '').replace(/[^\w]+/g, '-')}`.replace(/-$/, '');
  await shape(sizes[0]);
  await page.goto(BASE + (url.startsWith('tab:') ? '/' : url)); await page.waitForTimeout(600); await page.waitForLoadState('networkidle').catch(() => {});
  if (url.startsWith('tab:')) { await page.getByRole('tab', { name: url.slice(4) }).first().click(); await page.waitForTimeout(500); await page.waitForLoadState('networkidle').catch(() => {}); }
  await page.waitForTimeout(500);
  if (E.TYPE !== '0') for (const f of (await page.locator('input:visible:not([type=checkbox]):not([aria-label^=Search]), textarea:visible').all()).slice(0, 3)) if (!(await f.inputValue())) await f.fill('Kept words').catch(() => {});
  let typed = await page.evaluate(() => [...document.querySelectorAll('input,textarea')].filter((e) => e.value === 'Kept words').length);
  for (const [i, name] of sizes.entries()) {
    const mark = (at, x) => { const k = `${label} ${x}`; if (said.has(k)) return; said.add(k); faults.push(`${label} @${at}: ${x}`); };
    if (i) {
      await page.evaluate(`(${main})()?.scrollTo(0, (${main})().scrollHeight * 0.4)`); await page.waitForTimeout(60);
      const was = await page.evaluate(`(() => { const m = (${main})(); return m && m.scrollTop > 0 ? m.scrollTop / m.scrollHeight : null; })()`);
      const place = page.url();
      await shape(name); await page.waitForTimeout(950);
      const now = await page.evaluate(`(() => { const m = (${main})(); return m ? { part: m.scrollTop / m.scrollHeight, end: m.scrollTop + m.clientHeight >= m.scrollHeight - 3 } : null; })()`);
      if (was !== null && now && !now.end && Math.abs(now.part - was) > 0.12) mark(name, `PLACE LOST ${was.toFixed(2)} to ${now.part.toFixed(2)}`);
      const still = await page.evaluate(() => [...document.querySelectorAll('input,textarea')].filter((e) => e.value === 'Kept words').length);
      if (still < typed) { mark(name, `TYPED WORDS LOST ${typed} to ${still}`); typed = still; }
      if (page.url() !== place) mark(name, 'THE SCREEN CHANGED');
      await page.evaluate(`(${main})()?.scrollTo(0, 0)`); await page.waitForTimeout(60);
    }
    for (const x of await page.evaluate(look, { side: DEVICES[name][2], dark: !!E.DARK })) mark(name, x);
    if (E.LONG) { const more = await page.evaluate(`(() => { const m = (${main})(); return m ? m.scrollHeight - m.clientHeight : 0; })()`); if (more > 0) { await page.setViewportSize({ width: DEVICES[name][0], height: Math.min(6000, DEVICES[name][1] + more) }); await page.waitForTimeout(250); } }
    await page.screenshot({ path: `${OUT}/${label}@${name}.jpg`, type: 'jpeg', quality: 72 });
  }
  for (const e of new Set(errors)) faults.push(`${label}: ERROR ${e}`);
  await ctx.close();
}
let k = 0;
await Promise.all(Array.from({ length: Number(E.JOBS ?? 3) }, async () => { while (k < list.length) { const it = list[k++]; await one(it).catch((e) => faults.push(`${it.join(' ')}: ${e.message.split('\n')[0]}`)); } }));
await browser.close();
fs.writeFileSync(`${OUT}/faults.txt`, faults.join('\n'));
console.log(faults.join('\n') || 'No faults.', `\n${list.length} screens, ${sizes.length} sizes, ${faults.length} faults`);
