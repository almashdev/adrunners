import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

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
  it.each(['src/server/capture.ts', 'src/app/api/game/route.ts', 'src/server/actions/account.ts'])('%s verifies it on the server and fails closed in production', (f) => {
    const src = read(f);
    expect(src).toMatch(/verifyTurnstile\(\{ secret: env\.turnstileSecret/);
    expect(src).toMatch(/allowMissingSecret: !env\.isProduction/);
  });
});
