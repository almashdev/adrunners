import { describe, expect, it } from 'vitest';
import { negativeHits } from '@almash/kit/seo';
import { addressable, basePaths, coreCount, coreFiles, coreUrl, resolve, CORE_FILE } from '@/lib/seo-grid/engine';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { placeBySlug, placeIndex } from '@/lib/seo-grid/places';

const get = (p: string) => resolve(ADRUNNERS, p);
describe('SEO grid (REQ-071)', () => {
  it('loads the place set and Toronto passes the facts gate', () => {
    const t = placeBySlug('canada-ontario-toronto'); expect(t?.feature).toBe('city');
    expect(placeIndex().coreSet.has('canada-ontario-toronto')).toBe(true);
  });
  it('resolves a base page, a use case, a synonym and a place', () => {
    const base = get('/advertise/door-hangers/4x9/heavy-stock-16pt/1000'); expect(base?.index).toBe(true);
    expect(base?.page.h1).toMatch(/4 x 9 in door hangers on heavy 16pt stock/);
    const inTo = get('/advertise/door-hangers/4x9/heavy-stock-16pt/1000/in/canada-ontario-toronto'); expect(inTo?.index).toBe(true); expect(inTo?.page.lead).toMatch(/Greater Toronto Area/);
    expect(get('/advertise/door-hangers/for/restaurants')?.index).toBe(false);
    expect(get('/advertise/leaflets')?.index).toBe(false); expect(get('/advertise/leaflets')?.page.faqs[0]?.question).toMatch(/leaflets/);
    expect(get('/advertise/door-hangers/nope')).toBeNull(); expect(get('/advertise/flyers/in/nowhere-land')).toBeNull(); expect(get('/for/political')?.index).toBe(true);
  });
  it('says coming soon for a place outside the service and still serves it', () => {
    const far = placeIndex().all.find((p) => p.feature === 'city' && p.country === 'FR'); expect(far).toBeTruthy();
    const f = get(`/advertise/flyers/in/${far!.slug}`); expect(f?.index).toBe(false); expect(f?.page.lead).toMatch(/coming soon/);
  });
  it('compares channels, methods and neighbouring places', () => {
    expect(get('/compare/ad-channels/flyers-vs-direct-mail')).toBeNull(); expect(get('/compare/ad-channels/flyers-vs-door-hangers')).toBeNull();
    expect(get('/compare/ad-channels/direct-mail-vs-door-hangers')).not.toBeNull(); expect(get('/compare/ad-channels/digital-ads-vs-flyers')).not.toBeNull();
    const t = placeBySlug('canada-ontario-toronto')!; const n = placeIndex().nearby(t, 8)[0]!.place;
    expect(get(`/compare/areas/${t.slug}/vs/${n.slug}`)).not.toBeNull(); expect(get(`/compare/areas/${t.slug}/vs/canada-ontario-sudbury`)).toBeNull();
  });
  it('counts addresses by arithmetic and every sitemap address resolves as indexable', () => {
    const a = addressable(ADRUNNERS); expect(a.total).toBeGreaterThan(1_000_000_000); expect(coreFiles(ADRUNNERS)).toBe(Math.ceil(coreCount(ADRUNNERS) / CORE_FILE));
    for (const i of [0, 1, coreCount(ADRUNNERS) - 1, 123_456]) { const r = get(coreUrl(ADRUNNERS, i)); expect(r, coreUrl(ADRUNNERS, i)).not.toBeNull(); expect(r!.index, coreUrl(ADRUNNERS, i)).toBe(true); }
  });
  it('keeps sampled pages within the SEO rules, positive and free of dashes', () => {
    const bases = basePaths(ADRUNNERS); const places = ['', '/in/canada-ontario-toronto', '/in/canada', '/for/restaurants/in/canada-ontario-mississauga'];
    for (let i = 0; i < bases.length; i += 7) for (const pl of places) {
      const path = pl.startsWith('/for') ? (bases[i]!.startsWith('/for/') ? bases[i]! : `${bases[i]}${pl}`) : `${bases[i]}${pl}`;
      const r = get(path); expect(r, path).not.toBeNull(); const g = r!.page;
      expect(g.title.length, `${path} title`).toBeGreaterThanOrEqual(20); expect(g.title.length, `${path} title`).toBeLessThanOrEqual(52);
      expect(g.description.length, `${path} description`).toBeGreaterThanOrEqual(70); expect(g.description.length, `${path} description`).toBeLessThanOrEqual(160);
      expect(negativeHits(JSON.stringify([g.lead, g.sections, g.faqs])), path).toEqual([]); expect(new RegExp(String.fromCharCode(91, 0x2014, 0x2013, 93)).test(JSON.stringify(g)), `${path} dash`).toBe(false);
    }
  });
});
