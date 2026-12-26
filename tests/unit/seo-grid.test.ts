import { describe, expect, it } from 'vitest';
import { negativeHits } from '@almash/kit/seo';
import { addressable, basePaths, coreCount, coreFiles, coreUrl, resolve, CORE_FILE } from '@/lib/seo-grid/engine';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { placeBySlug, placeIndex } from '@/lib/seo-grid/places';
import { boardForPath } from '@/lib/seo-grid/board';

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
    const far = placeIndex().all.find((p) => p.feature === 'city' && p.admin1 !== '08' && !placeIndex().coreSet.has(p.slug)) ?? placeIndex().all.find((p) => p.feature === 'region' && p.admin1 !== '08'); expect(far).toBeTruthy();
    const f = get(`/advertise/flyers/in/${far!.slug}`); expect(f?.page.lead).toMatch(/coming soon/); expect(get('/advertise/flyers/in/france-ile-de-france-paris')).toBeNull();
  });
  it('compares door hanger delivery with Canada Post Neighbourhood Mail on one page, with its sources', () => {
    const p = get('/compare/post-or-door/door-hanger-delivery-vs-neighbourhood-mail')!;
    expect(p.index).toBe(true);
    expect(p.page.table!.rows.every((r) => !r.includes('Not stated'))).toBe(true);
    expect(p.page.links.find((l) => l.title === 'Sources')!.links.every((l) => l.href.startsWith('https://www.canadapost-postescanada.ca/'))).toBe(true);
  });
  it('compares channels, methods and neighbouring places', () => {
    expect(get('/compare/ad-channels/flyers-vs-direct-mail')).toBeNull(); expect(get('/compare/ad-channels/flyers-vs-door-hangers')).toBeNull();
    expect(get('/compare/ad-channels/direct-mail-vs-door-hangers')).not.toBeNull(); expect(get('/compare/ad-channels/digital-ads-vs-flyers')).not.toBeNull();
    const t = placeBySlug('canada-ontario-toronto')!; const n = placeIndex().nearby(t, 8)[0]!.place;
    expect(get(`/compare/areas/${t.slug}/vs/${n.slug}`)).not.toBeNull(); expect(get(`/compare/areas/${t.slug}/vs/canada-ontario-ottawa`)).toBeNull();
  });
  it('counts addresses by arithmetic and every sitemap address resolves as indexable', () => {
    const a = addressable(ADRUNNERS); expect(a.total).toBeGreaterThan(500_000_000); expect(a.total).toBeLessThan(5_000_000_000); expect(coreFiles(ADRUNNERS)).toBe(Math.ceil(coreCount(ADRUNNERS) / CORE_FILE));
    for (const i of [0, 1, coreCount(ADRUNNERS) - 1, 123_456]) { const r = get(coreUrl(ADRUNNERS, i)); expect(r, coreUrl(ADRUNNERS, i)).not.toBeNull(); expect(r!.index, coreUrl(ADRUNNERS, i)).toBe(true); }
  });
  it('keeps sampled pages within the SEO rules, positive and free of dashes', () => {
    const bases = basePaths(ADRUNNERS); const places = ['', '/in/canada-ontario-toronto', '/in/canada', '/for/restaurants/in/canada-ontario-mississauga'];
    for (let i = 0; i < bases.length; i += 7) for (const pl of places) {
      if (pl.startsWith('/for') && bases[i]!.startsWith('/campaign/')) continue;
      const path = pl.startsWith('/for') ? (bases[i]!.startsWith('/for/') ? bases[i]! : `${bases[i]}${pl}`) : `${bases[i]}${pl}`;
      const r = get(path); expect(r, path).not.toBeNull(); const g = r!.page;
      expect(g.title.length, `${path} title`).toBeGreaterThanOrEqual(20); expect(g.title.length, `${path} title`).toBeLessThanOrEqual(52);
      expect(g.description.length, `${path} description`).toBeGreaterThanOrEqual(70); expect(g.description.length, `${path} description`).toBeLessThanOrEqual(160);
      expect(negativeHits(JSON.stringify([g.lead, g.sections, g.faqs])), path).toEqual([]); expect(new RegExp(String.fromCharCode(91, 0x2014, 0x2013, 93)).test(JSON.stringify(g)), `${path} dash`).toBe(false);
    }
  });
  it('sells only what the rate card has: no door jamb or direct mail pages (almash REQ-012)', () => {
    for (const p of ['/campaign/restaurants/door-jamb', '/campaign/roofing/direct-mail/print-only']) expect(get(p), p).toBeNull();
  });
  it('has a page for printing only, delivery only and both, for each product and place (almash REQ-012)', () => {
    expect(get('/services/print-only')?.page.h1).toBe('Door hanger and flyer printing');
    expect(get('/services/print-only')?.page.cta.href).toBe('/#calculator'); expect(get('/services/distribution-only/flyers')?.page.cta.href).toBe('/request?need=delivery'); expect(get('/services/print-and-distribution')?.page.cta.href).toBe('/request');
    const f = get('/services/print-only/flyers/in/canada-ontario-toronto'); expect(f?.index).toBe(true); expect(f?.page.h1).toBe('Flyer printing in Toronto, Ontario');
    expect(get('/services/distribution-only/door-hangers')?.page.h1).toBe('Door hanger delivery'); expect(get('/services/print-and-distribution/flyers')?.page.h1).toBe('Flyer printing and delivery');
  });
  it('never says coming soon inside the area we deliver to (almash REQ-012)', () => {
    for (const p of ['canada-ontario-toronto', 'canada-ontario-etobicoke', 'canada-ontario-south-parkdale', 'canada-ontario-etobicoke-west-mall', 'canada-ontario-centennial-scarborough', 'canada-ontario-bayview-village', 'canada-ontario-newtonbrook-west', 'canada-ontario-keswick', 'canada-ontario-georgetown', 'canada-ontario-bowmanville']) { const r = get(`/advertise/flyers/in/${p}`); expect(r, p).not.toBeNull(); expect(r!.page.lead, p).not.toMatch(/coming soon/); }
    for (const p of ['canada-ontario-parkdale', 'canada-ontario-hamilton', 'canada-ontario-barrie', 'canada-ontario-ottawa']) expect(get(`/advertise/flyers/in/${p}`)?.page.lead, p).toMatch(/coming soon/);
  });
  it('builds the campaign family: industry synonyms, services, scope, layout, depth gate (REQ-025)', () => {
    const a = get('/campaign/restaurants/door-hangers/print-only'); expect(a?.index).toBe(true);
    expect(a?.page.h1).toMatch(/restaurant door hangers, print only/i); expect(JSON.stringify(a?.page.sections)).toMatch(/hands them back/);
    expect(get('/campaign/pizzeria/leaflets/distribution-only')?.index).toBe(false);
    const syn = get('/campaign/pizzeria/handbills/distribution-only'); expect(syn?.index).toBe(false); expect(syn?.page.canonical).toBe('/campaign/restaurants/flyers/distribution-only');
    expect(JSON.stringify(syn?.page.sections)).toMatch(/already printed/);
    expect(get('/campaign/roofing/flyers/print-and-distribution/full-campaign')).not.toBeNull(); expect(get('/campaign/roofing/flyers/print-and-distribution/full-campaign/full-sheet-both-sides')).toBeNull();
    expect(get('/campaign/roofing/flyers/nope')).toBeNull();
    expect(get('/campaign/roofing/flyers/print-only/for/gyms')).toBeNull();
    // scope is a page level again (5B cap); layout stays data
    expect(get(`/campaign/roofing/flyers/print-only/in/canada-ontario-toronto`)?.index).toBe(true);
    expect(get('/campaign/roofing/flyers/print-only/full-campaign/in/canada-ontario-toronto')).not.toBeNull();
    expect(get("/campaign/roofing/flyers/print-only")?.page.links.flatMap((l) => l.links).some((l) => l.href.includes("/for/"))).toBe(false);
  });
  it('gives every indexed campaign page in one place a different title and description', () => {
    const long = placeIndex().core.filter((p) => p.feature === 'city' && p.name.length <= 12).reduce((x, y) => (y.name.length > x.name.length ? y : x));
    for (const slug of ['canada-ontario-toronto', long.slug]) {
      const seen = new Set<string>(); const desc = new Set<string>(); let n = 0;
      for (const base of basePaths(ADRUNNERS, true)) {
        if (!base.startsWith('/campaign/')) continue; const u = `${base}/in/${slug}`;
        const g = get(u)!.page; n++; expect(seen.has(g.title), `${u} title`).toBe(false); expect(desc.has(g.description), `${u} description`).toBe(false); seen.add(g.title); desc.add(g.description);
      }
      expect(n).toBeGreaterThan(300);
    }
  });
  it('shows only real data cards on a page (REQ-081/082)', () => {
    expect(boardForPath('/campaign')).toBeNull();
    const b = boardForPath('/campaign/restaurants/door-hangers/print-only/in/canada-ontario-toronto')!;
    const ids = b.sections.map((x) => x.id);
    expect(ids).toEqual(['dwellings', 'nearby', 'mailboxes', 'industry']); // what this page is about; the place's other facts stand once, on its own page (REQ-112)
    expect(boardForPath('/in/canada-ontario-toronto')!.sections.map((x) => x.id)).toEqual(expect.arrayContaining(['people', 'age', 'income', 'daylight', 'holidays', 'services']));
    expect(b.sources.every((x) => x.name && x.url)).toBe(true);
    expect(JSON.stringify(b.sections.filter((x) => x.id !== 'income'))).not.toMatch(/\$\d/); // census income is data, not a price
    const noPlace = boardForPath('/advertise/flyers')!; expect(noPlace.sections.map((x) => x.id)).not.toContain('daylight');
    expect(boardForPath('/campaign/restaurants/flyers')!.sections.find((x) => x.id === 'industry')?.paras.length).toBe(3);
  });
  it('builds price and holiday cards from the rate card and the rules, and hides what has no data (REQ-025)', () => {
    const site = { settings: { dist_base_cents_per_door: 8, bundle_discount_pct: 10, qty_min: 500, qty_max: 25000, qty_step: 500 }, areas: [], slot_types: [], industries: [],
      rates: [{ kind: 'print_base', key: '5.5x8.5', value: 0.11 }, { kind: 'color_mult', key: 'Full Colour', value: 1 }, { kind: 'sides_mult', key: 'Single Sided', value: 1 }, { kind: 'sides_mult', key: 'Double Sided', value: 1.55 }, { kind: 'paper_add', key: 'Standard', value: 0 }, { kind: 'paper_add', key: 'Premium (18pt)', value: 0.014 }, { kind: 'qty_break', key: '1000', value: 0.88 }, { kind: 'freq_mult', key: 'One-Time', value: 1 }, { kind: 'freq_mult', key: 'Monthly (4 drops)', value: 3.6 }] };
    const b = boardForPath('/campaign/restaurants/flyers/print-only/in/canada-ontario-toronto', site, new Date('2026-12-06T12:00:00Z'))!;
    const ids = b.sections.map((x) => x.id); expect(ids).toEqual(expect.arrayContaining(['prices-print', 'prices-delivery']));
    const pr = b.sections.find((x) => x.id === 'prices-print')!; expect(pr.stats?.[0]?.value).toBe('$97'); expect(JSON.stringify(pr.table)).toMatch(/\$0\.11 per piece/);
    const h = boardForPath('/schedule/flyers/monthly/in/canada-ontario-toronto', site, new Date('2026-12-06T12:00:00Z'))!.sections.find((x) => x.id === 'holidays')!; expect(h.timeline?.map((e) => `${e.title} ${e.when}`)).toEqual(expect.arrayContaining(['Christmas Day December 25', 'Good Friday March 26', 'Family Day February 15', 'Victoria Day May 24', 'Labour Day September 6', 'Thanksgiving October 11']));
    expect(boardForPath('/campaign/restaurants/flyers', null)!.sections.map((x) => x.id)).not.toContain('prices-print');
    expect(ids).not.toContain('cultural-calendar'); expect(ids).not.toContain('bylaws'); expect(ids).toContain('mailboxes');
  });
});
