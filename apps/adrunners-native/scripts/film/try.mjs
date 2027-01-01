// The films' jobs in a browser against the made-up business (seed.mts --stay), so a wrong button name is found here and not on the Mac:
//   node scripts/look/build.mjs /tmp/look && SITE=3360 node scripts/look/serve.mjs /tmp/look     then     node scripts/film/try.mjs /tmp/adr-film [role,role]
// A picture after every step in <folder>/try. The camera and the keyboard are only real on the Simulator.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { JOBS } from './jobs.mjs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? import.meta.dirname}/x.js`)('playwright');
const [dir, only] = process.argv.slice(2), { people, ids } = JSON.parse(fs.readFileSync(`${dir}/plan.json`)), WEB = `http://127.0.0.1:${Number(process.env.SITE ?? 3360) + 6}`, DB = process.env.DB ?? 'postgres://postgres@127.0.0.1:55404/adrunners_film';
const ask = (q) => execFileSync('psql', ['-XAtc', q.replace(/\$(\w+)/g, (_, k) => ids[k]), DB], { encoding: 'utf8' }).trim();
const browser = await chromium.launch(); let bad = 0;
const find = ({ name, field }) => { const sheet = [...document.querySelectorAll('[aria-modal=true]')].pop() ?? document;
  return [...sheet.querySelectorAll(field ? 'input,textarea' : '[aria-label],[tabindex],button')].filter((e) => { const l = e.getAttribute('aria-label') ?? e.textContent ?? '', r = e.getBoundingClientRect(); return r.width && e.getAttribute('aria-disabled') !== 'true' && getComputedStyle(e).visibility !== 'hidden' && (l === name || l.startsWith(`${name}: `) || (name[0] === '~' && l.includes(name.slice(1)))); }).pop() ?? null; };
for (const [role, job] of Object.entries(JOBS).filter(([r]) => !only || only.split(',').includes(r))) {
  const out = `${dir}/try/${role}`; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const page = await (await browser.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true })).newPage(); let n = 0;
  await page.addInitScript((p) => { localStorage.setItem('ss:adrunners.portal', p.portal); for (const [k, v] of Object.entries(p.keys)) localStorage.setItem(`ss:${k}`, v); }, people[role]);
  await page.goto(`${WEB}/`); await page.waitForTimeout(2500);
  const fault = (m) => { bad++; console.log(`FAULT ${role} step ${n}: ${m}`); }, shot = (s) => page.screenshot({ path: `${out}/${String(n).padStart(2, '0')}-${s.replace(/\W+/g, '_').slice(0, 30)}.png` });
  await shot('start');
  for (const s of job.steps) {
    n++; execFileSync('psql', ['-XAqc', 'delete from app.rate_limit_hits', DB]);
    if (s.wait) await page.waitForTimeout(Math.min(s.wait, 1500));
    else if (s.path) await page.goto(`${WEB}${s.path}`);
    else if (s.read) await page.evaluate((k) => { const l = [...document.querySelectorAll('*')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4 && e.getBoundingClientRect().width > 300).pop(); l?.scrollBy(0, innerHeight * 0.6 * k); }, s.read);
    else {
      const name = s.back ? 'Back' : s.press ?? s.field; let el = null;
      for (let i = 0; i < 24 && !el; i++) { el = (await page.evaluateHandle(find, { name, field: !!s.field })).asElement(); if (!el) await page.waitForTimeout(250); }
      if (!el) { fault(`no ${s.press ? 'button' : 'field'} "${name}". Here: ${(await page.evaluate(() => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')))).join(' | ').slice(-900)}`); await shot('missing'); break; }
      await el.scrollIntoViewIfNeeded(); if (s.press || s.back) await el.click({ timeout: 5000 }).catch((e) => fault(e.message.slice(0, 300))); else await el.fill(s.text);
    }
    await page.waitForTimeout(900); await shot(s.press ?? s.field ?? (s.read ? 'read' : 'wait'));
  }
  const got = ask(job.done); console.log(`${role}: ${n} steps, done ${got}`); if (!Number(got)) fault('the job is not in the database'); await page.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
