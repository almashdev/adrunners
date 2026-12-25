import { describe, expect, it } from 'vitest';
import { DEFAULT_DOMAIN, domainFrom, domainSettings, isDomain, originFrom, wrongDomain } from '@/lib/domain';
// @ts-expect-error a plain script without types
import { inScope, swap } from '../../scripts/set-domain.mjs';

describe('the domain setting', () => {
  it('takes SITE_DOMAIN first, then a public production address, then the default', () => {
    expect(domainFrom({ SITE_DOMAIN: ' https://www.New-Ads.ca/x ' })).toBe('new-ads.ca');
    expect(domainFrom({ APP_URL: 'https://www.other.ca', APP_ENV: 'production' })).toBe('other.ca');
    for (const e of [{}, { APP_URL: 'http://127.0.0.1:3000', APP_ENV: 'production' }, { APP_URL: 'https://staging.other.ca', APP_ENV: 'staging' }, { SITE_DOMAIN: 'not a domain' }]) expect(domainFrom(e)).toBe(DEFAULT_DOMAIN);
    expect(isDomain('a.b')).toBe(false);
  });
  it('gives the public address: the setting wins over APP_URL', () => {
    expect(originFrom({ SITE_DOMAIN: 'new-ads.ca', APP_URL: 'https://old.ca' })).toBe('https://new-ads.ca');
    expect(originFrom({ APP_URL: 'http://127.0.0.1:3340/' })).toBe('http://127.0.0.1:3340');
    expect(originFrom({})).toBe(`https://${DEFAULT_DOMAIN}`);
  });
  it('lists saved settings that name another domain, and nothing when all agree', () => {
    expect(wrongDomain(domainSettings('new-ads.ca'), 'new-ads.ca')).toEqual([]);
    const w = wrongDomain({ ...domainSettings('new-ads.ca'), site_origin: 'https://old.ca', from_email: 'Ads <hello@mail.old.ca>', etransfer_email: '' }, 'new-ads.ca');
    expect(w.map((x) => x.key)).toEqual(['site_origin', 'from_email']);
    expect(w[1]!.want).toContain('@mail.new-ads.ca>');
  });
});

describe('scripts/set-domain.mjs', () => {
  it('leaves the test for the lost address alone: it lives in the database, out of its reach', () => {
    expect(inScope('db/migrations/0112_own_address.sql')).toBe(false);
    expect(inScope('db/tests/99_own_address.sql')).toBe(false);
  });
  it('changes addresses, emails and subdomains, and leaves look-alikes and the bundle id', () => {
    const t = 'https://old.ca/x sales@old.ca hello@mail.old.ca Old.ca. my-old.ca old.ca.uk old.cat ca.old.app';
    expect(swap(t, 'old.ca', 'new-ads.ca')).toBe('https://new-ads.ca/x sales@new-ads.ca hello@mail.new-ads.ca new-ads.ca. my-old.ca old.ca.uk old.cat ca.old.app');
  });
  it('finds the name inside a regular expression and an encoded address', () => {
    expect(swap('/https%3A%2F%2Fold\\.ca%2Fauth/ x%40old.ca', 'old.ca', 'new-ads.ca')).toBe('/https%3A%2F%2Fnew-ads\\.ca%2Fauth/ x%40new-ads.ca');
  });
  it('never touches migrations or records', () => {
    for (const p of ['db/migrations/0007_settings_flows.sql', 'docs/owner/master-spec.md', 'package-lock.json', 'public/logo.png']) expect(inScope(p)).toBe(false);
    for (const p of ['src/lib/domain.ts', 'apps/adrunners-native/store/ios/en-CA/support_url.txt', 'apps/adrunners-native/brand.json', '.env.example', 'docs/apps/store-listing.md']) expect(inScope(p)).toBe(true);
  });
});
