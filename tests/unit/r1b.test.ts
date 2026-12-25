import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkUpload, RULES } from '@almash/kit/security';
import { places } from '@almash/kit/places';
import { runGscSyncNow } from '@almash/kit/seo';
import { FakeAuth } from '@/integrations/auth/fake';
import { goTrue } from '@/integrations/auth/gotrue';
import { fakeSearchCalls, fakeSearchFetch } from '@/integrations/search/fake';
import { FUNCTIONS, DB_SCHEMA } from '@/lib/db/types';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

process.env.SESSION_SECRET = 'unit-test-session-secret-0123456789';

describe('generated database types', () => {
  it('were generated from this schema', () => { expect(DB_SCHEMA).toBe(SCHEMA_MARKER); });
  it('list every function the server calls in the source', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name)) files.push(p); } };
    walk('src');
    const called = new Set<string>();
    for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\brpc(?:<[^(]*>)?\(\s*'([a-z_]+)'/g)) called.add(m[1]!);
    expect(called.size).toBeGreaterThan(30);
    for (const name of called) expect(Object.keys(FUNCTIONS), name).toContain(name);
  });
});

describe('advertiser session cookie', () => {
  it('opens what it sealed, and nothing that was changed or has expired', async () => {
    const { sealAccount, openAccount } = await import('@/server/account');
    const id = '00000000-0000-4000-8000-000000000001';
    const v = sealAccount(id, 3, Date.parse('2026-11-13T00:00:00Z'));
    expect(openAccount(v, Date.parse('2026-11-14T00:00:00Z'))).toEqual({ id, session: 3 });
    expect(openAccount(v, Date.parse('2027-01-01T00:00:00Z'))).toBeNull();
    const [payload, mac] = v.split('.');
    const forged = Buffer.from(JSON.stringify({ u: '00000000-0000-4000-8000-000000000002', x: 9999999999 })).toString('base64url');
    expect(openAccount(`${forged}.${mac}`)).toBeNull();
    expect(openAccount(`${payload}.${mac!.slice(0, -2)}xx`)).toBeNull();
    expect(openAccount(undefined)).toBeNull();
    expect(openAccount('junk')).toBeNull();
  });
});

describe('advertiser sign-in adapters', () => {
  it('fake: sign up, confirm once, password, reset', async () => {
    const a = new FakeAuth();
    const up = await a.signUp('pat@example.test', 'Pat');
    expect(up.ok).toBe(true);
    expect((await a.password('pat@example.test', 'a-long-password')).ok).toBe(false);   // not confirmed yet
    const token = up.ok ? up.value.tokenHash : '';
    expect((await a.verify(token, 'recovery')).ok).toBe(false);                          // wrong kind spends the token
    const up2 = await a.signUp('pat@example.test', 'Pat');
    const s = await a.verify(up2.ok ? up2.value.tokenHash : '', 'signup');
    expect(s.ok).toBe(true);
    expect((await a.verify(up2.ok ? up2.value.tokenHash : '', 'signup')).ok).toBe(false); // once only
    if (s.ok) { expect(s.value.firstProof).toBe(true); expect((await a.setPassword(s.value.accessToken, 'a-long-password')).ok).toBe(true); }
    expect((await a.password('pat@example.test', 'a-long-password')).ok).toBe(true);
    expect((await a.password('pat@example.test', 'wrong')).ok).toBe(false);
    expect((await a.signUp('pat@example.test', 'Pat')).ok).toBe(false);
    expect((await a.recovery('nobody@example.test'))).toEqual({ ok: true, value: null });
    if (s.ok) { expect((await a.setPassword(s.value.accessToken, 'brand-new-password')).ok).toBe(true); expect((await a.password('pat@example.test', 'brand-new-password')).ok).toBe(true); }
  });
  it('real adapter: asks the auth service with the service key, sends no email itself, and maps answers to plain words', async () => {
    const seen: Array<{ url: string; auth: string; body: Record<string, unknown> }> = [];
    const answers: Array<[number, unknown]> = [[200, { hashed_token: 'h1' }], [404, { error_code: 'user_not_found' }], [200, { properties: { hashed_token: 'h2' } }],
      [200, { access_token: 'at', user: { id: 'u1', email: 'Pat@Example.test', email_confirmed_at: '2026-11-01T00:00:00Z', user_metadata: { name: 'Pat' } } }], [400, { error_code: 'invalid_credentials' }], [403, { error_code: 'otp_expired' }]];
    const f = (async (url: string, init: RequestInit) => { seen.push({ url, auth: (init.headers as Record<string, string>).authorization!, body: JSON.parse(String(init.body ?? '{}')) as Record<string, unknown> }); const [status, body] = answers.shift()!; return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
    const a = goTrue({ url: 'http://auth.internal:9999/', publicUrl: 'https://api.example.test/auth/v1', serviceKey: 'service-key', google: true }, f);
    expect(await a.signUp('pat@example.test', 'Pat')).toEqual({ ok: true, value: { tokenHash: 'h1' } });
    expect(seen[0]).toMatchObject({ url: 'http://auth.internal:9999/admin/generate_link', auth: 'Bearer service-key', body: { type: 'signup', email: 'pat@example.test' } });
    expect(String(seen[0]!.body.password).length).toBeGreaterThan(40);   // a password nobody knows
    expect(await a.magicLink('new@example.test')).toEqual({ ok: true, value: { tokenHash: 'h2', kind: 'signup' } });   // no account yet: made, confirmed by the link
    const s = await a.password('pat@example.test', 'x');
    expect(s).toMatchObject({ ok: true, value: { accessToken: 'at', user: { id: 'u1', email: 'pat@example.test', name: 'Pat' } } });
    expect(await a.password('pat@example.test', 'x')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await a.verify('gone', 'magiclink')).toMatchObject({ ok: false, reason: 'expired' });
    expect(a.googleUrl('https://adrunners.ca/auth/callback', 'chal')).toMatch(/^https:\/\/api\.example\.test\/auth\/v1\/authorize\?provider=google&redirect_to=https%3A%2F%2Fadrunners\.ca%2Fauth%2Fcallback&code_challenge=chal&code_challenge_method=s256$/);
    const down = goTrue({ url: 'http://auth.internal:9999', publicUrl: 'https://api.example.test/auth/v1', serviceKey: 'k', google: false }, (async () => { throw new Error('refused'); }) as unknown as typeof fetch);
    expect(await down.password('a@example.test', 'x')).toMatchObject({ ok: false, reason: 'down' });
    expect(down.googleUrl('x', 'y')).toBeNull();
  });
});

describe('artwork upload checks', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const enc = (s: string) => new TextEncoder().encode(s);
  it('takes PNG, JPEG and PDF by their bytes', () => {
    expect(checkUpload(png, RULES.artwork)).toMatchObject({ ok: true, ext: 'png' });
    expect(checkUpload(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]), RULES.artwork)).toMatchObject({ ok: true, ext: 'jpg' });
    expect(checkUpload(enc('%PDF-1.7 ...'), RULES.artwork)).toMatchObject({ ok: true, ext: 'pdf' });
  });
  it('refuses an SVG, a script, an HTML page, an empty file and a file over the cap, whatever the name says', () => {
    for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>', '<?xml version="1.0"?><svg></svg>', '<script>alert(1)</script>', '<!doctype html><html></html>', 'GIF89a', 'MZ\u0090']) {
      expect(checkUpload(enc(bad), RULES.artwork).ok, bad).toBe(false);
    }
    expect(checkUpload(new Uint8Array(0), RULES.artwork).ok).toBe(false);
    expect(checkUpload(png, { kind: 'image_or_pdf', maxBytes: 4 }).ok).toBe(false);
    expect(RULES.artwork.maxBytes).toBe(25 * 1024 * 1024);
  });
  it('the disk store keeps files under its folder and never overwrites', async () => {
    process.env.STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-store-'));
    const { diskStore } = await import('@/integrations/storage');
    const st = diskStore(process.env.STORAGE_DIR);
    await st.put('artwork/2026/11/a.png', png, 'image/png');
    expect((await st.get('artwork/2026/11/a.png'))?.contentType).toBe('image/png');
    await expect(st.put('artwork/2026/11/a.png', png, 'image/png')).rejects.toThrow();
    await expect(st.put('../outside.png', png, 'image/png')).rejects.toThrow();
    await expect(st.put('/etc/x.png', png, 'image/png')).rejects.toThrow();
    expect(await st.get('artwork/none.png')).toBeNull();
    await st.delete('artwork/2026/11/a.png');
    expect(await st.get('artwork/2026/11/a.png')).toBeNull();
    fs.rmSync(process.env.STORAGE_DIR, { recursive: true, force: true });
  });
});

describe('search services with fake adapters', () => {
  it('IndexNow sends the host, the key, the key file address and full page addresses', async () => {
    const { indexNow } = await import('@/integrations/search');
    fakeSearchCalls.length = 0;
    expect(await indexNow('https://adrunners.ca/', 'abc123key', ['/pricing', '/areas'], fakeSearchFetch)).toMatchObject({ ok: true, status: 202 });
    expect(JSON.parse(fakeSearchCalls[0]!.body)).toEqual({ host: 'adrunners.ca', key: 'abc123key', keyLocation: 'https://adrunners.ca/indexnow.txt', urlList: ['https://adrunners.ca/pricing', 'https://adrunners.ca/areas'] });
    const busy = (async () => new Response('', { status: 429 })) as unknown as typeof fetch;
    expect(await indexNow('https://adrunners.ca', 'k', ['/'], busy)).toMatchObject({ ok: false, status: 429 });
    const dead = (async () => { throw new Error('x'); }) as unknown as typeof fetch;
    expect(await indexNow('https://adrunners.ca', 'k', ['/'], dead)).toMatchObject({ ok: false, status: 0 });
  });
  it('the Search Console sync reads figures, sends the sitemap and hands the database one result', async () => {
    let finished: Record<string, unknown> | null = null;
    const out = await runGscSyncNow({ keys: { id: 'client', secret: 'secret' }, origin: 'https://adrunners.ca', callbackUrl: 'https://adrunners.ca/staff/seo/callback' },
      { begin: async () => ({ due: true, connected: true, refresh_token: 'fake-refresh', inspect_max: 2, pages: ['/faq', '/pricing'] }), finish: async (p) => { finished = p; return null; } }, fakeSearchFetch);
    expect(out).toMatchObject({ status: 'synced', property: 'sc-domain:adrunners.ca', pages: 2, rows: 1, sitemap: true, inspected: 1 });
    expect(finished).toMatchObject({ ok: true, totals: { clicks: 12, impressions: 480 } });
    expect(JSON.stringify(finished)).not.toContain('fake-refresh');
    const idle = await runGscSyncNow({ keys: null, origin: 'https://adrunners.ca', callbackUrl: 'x' }, { begin: async () => ({ due: false }), finish: async () => null }, fakeSearchFetch);
    expect(idle.status).toBe('not_due');
  });
});

describe('places (kit 0.3.1)', () => {
  it('has the 444 Ontario municipalities and only figures from a named source (kit facts.ts)', () => {
    expect(places.all()).toHaveLength(444);
    expect(places.bySlug('oakville')).toMatchObject({ name: 'Oakville', parent: 'halton' });
    expect(places.hasFacts('oakville')).toBe(true);
    expect(places.all().filter((p) => p.tier === 'upper').every((p) => p.population === null && p.lat === null)).toBe(true);
  });
});
