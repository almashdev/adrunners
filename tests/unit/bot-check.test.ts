import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Every public form must send the Turnstile answer and the server must verify it (the Zillions audit found forms that
// never sent it, which would have refused every submission in production). The checks read the source, so a new public
// form that skips the bot check fails here.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const walk = (d: string): string[] => readdirSync(join(process.cwd(), d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const forms = walk('src/features').filter((f) => f.endsWith('.tsx') && /sendLead\(|fetch\('\/api\/game'/.test(read(f)) && !f.endsWith('site/forms.tsx'));

describe('bot check on public forms', () => {
  it('finds the public lead forms', () => expect(forms.length).toBeGreaterThanOrEqual(5));
  it.each(forms)('%s draws the widget and sends the answer', (f) => {
    const src = read(f);
    expect(src).toMatch(/<Turnstile onToken=\{/);
    expect(src).toMatch(/turnstile: (token|form\.turnstile)/);
  });
  it('the sign-up form sends the answer', () => expect(read('src/features/account/AuthForms.tsx')).toMatch(/name="cf-turnstile-response"/));
  it('the answer is renewed after every send', () => {
    expect(read('src/features/site/forms.tsx')).toMatch(/resetBotCheck\(\)\s*\n\s*if \(res\.ok/);
    expect(read('src/features/games/GamePopup.tsx')).toMatch(/resetBotCheck\(\)/);
    expect(read('src/features/account/AuthForms.tsx')).toMatch(/resetBotCheck\(\)/);
  });
  it.each(['src/server/capture.ts', 'src/app/api/game/route.ts', 'src/app/api/waitlist/route.ts', 'src/app/api/page/[slug]/route.ts', 'src/server/actions/account.ts', 'src/server/staff-pages.ts'])('%s asks the one check on the server', (f) => {
    expect(read(f)).toMatch(/isPerson\((req\.headers|await headers\(\)|bot\.headers), /);
  });
  it('no other file runs its own check', () => expect(walk('src').filter((f) => /\.tsx?$/.test(f) && /verifyTurnstile\(/.test(read(f)))).toEqual(['src/server/person.ts']));
});

describe('the check itself', () => {
  const page = { host: 'site.example.test', origin: 'https://site.example.test' };
  const at = async (vars: Record<string, string>, h: Record<string, string>, token?: string) => {
    for (const [k, x] of Object.entries({ APP_ENV: '', NODE_ENV: 'production', TURNSTILE_SECRET: '', ...vars })) vi.stubEnv(k, x);
    const { isPerson } = await import('@/server/person');
    return isPerson(new Headers(h), token);
  };
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it('live without a secret: only a form from our own page', async () => {
    expect(await at({ APP_ENV: 'production' }, page)).toBe(true);
    for (const h of [{ host: page.host }, { ...page, origin: 'https://other.example.test' }, { ...page, origin: 'null' }] as Array<Record<string, string>>) expect(await at({ APP_ENV: 'production' }, h)).toBe(false);
  });
  it('a built server that was not told which site it is counts as live', async () => {
    expect(await at({}, { host: page.host })).toBe(false);
    expect(await at({ APP_ENV: 'test' }, { host: page.host })).toBe(true);
  });
  it('with a secret the answer decides, our own page or not', async () => {
    expect(await at({ APP_ENV: 'production', TURNSTILE_SECRET: 'k' }, page)).toBe(false);
    vi.stubGlobal('fetch', async () => new Response('{"success":false}'));
    expect(await at({ APP_ENV: 'production', TURNSTILE_SECRET: 'k' }, page, 't')).toBe(false);
    vi.stubGlobal('fetch', async () => new Response('{"success":true}'));
    expect(await at({ APP_ENV: 'production', TURNSTILE_SECRET: 'k' }, page, 't')).toBe(true);
  });
  it('the image says it is the live site', () => expect(read('infra/Dockerfile')).toMatch(/^ENV .*\bAPP_ENV=production\b/m));
});
