import { describe, expect, it } from 'vitest';
import { fileTotal, negativeHits } from '@almash/kit/seo';
import { basePaths, gridCount, gridParts, resolve } from '@/lib/seo-grid/engine';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { placeBySlug, placeIndex } from '@/lib/seo-grid/places';
import { boardForPath } from '@/lib/seo-grid/board';

const get = (p: string) => resolve(ADRUNNERS, p);
describe('SEO grid (REQ-071)', () => {
  it('loads the place set', () => {
    const t = placeBySlug('canada-ontario-toronto'); expect(t?.feature).toBe('city');
  });
  it('resolves a base page, a use case and a place; a synonym moves to the plain address', () => {
    const base = get('/advertise/door-hangers/4x9/heavy-stock-16pt/1000'); expect(base?.moved).toBeUndefined();
    expect(base?.page.h1).toMatch(/4 x 9 in door hangers on heavy 16pt stock/);
    const inTo = get('/advertise/door-hangers/4x9/heavy-stock-16pt/1000/in/canada-ontario-toronto'); expect(inTo?.page.lead).toMatch(/Greater Toronto Area/);
    expect(get('/advertise/door-hangers/for/restaurants')?.moved).toBeUndefined();
    expect(get('/advertise/leaflets/for/gyms/in/canada-ontario-toronto')?.moved).toBe('/advertise/flyers/for/gyms/in/canada-ontario-toronto'); expect(JSON.stringify(get('/advertise/flyers')?.page.sections)).toMatch(/Also searched as: leaflets/);
    expect(get('/advertise/door-hangers/nope')).toBeNull(); expect(get('/advertise/flyers/in/nowhere-land')).toBeNull(); expect(get('/for/political')).not.toBeNull();
  });
  it('says coming soon for a place outside the service and still serves it', () => {
    const far = placeIndex().all.find((p) => p.feature === 'region' && p.admin1 !== '08'); expect(far).toBeTruthy();
    const f = get(`/advertise/flyers/in/${far!.slug}`); expect(f?.page.lead).toMatch(/coming soon/); expect(get('/advertise/flyers/in/france-ile-de-france-paris')).toBeNull();
  });
  it('compares door hanger delivery with Canada Post Neighbourhood Mail on one page, with its sources', () => {
    const p = get('/compare/post-or-door/door-hanger-delivery-vs-neighbourhood-mail')!;
    expect(p.page.table!.rows.every((r) => !r.includes('Not stated'))).toBe(true);
    expect(p.page.links.find((l) => l.title === 'Sources')!.links.every((l) => l.href.startsWith('https://www.canadapost-postescanada.ca/'))).toBe(true);
  });
  it('compares channels, methods and neighbouring places', () => {
    expect(get('/compare/ad-channels/flyers-vs-direct-mail')).toBeNull(); expect(get('/compare/ad-channels/flyers-vs-door-hangers')).toBeNull();
    expect(get('/compare/ad-channels/direct-mail-vs-door-hangers')).not.toBeNull(); expect(get('/compare/ad-channels/digital-ads-vs-flyers')).not.toBeNull();
    const t = placeBySlug('canada-ontario-toronto')!; const n = placeIndex().nearby(t, 8)[0]!.place;
    expect(get(`/compare/areas/${t.slug}/vs/${n.slug}`)).not.toBeNull(); expect(get(`/compare/areas/${t.slug}/vs/canada-ontario-ottawa`)).toBeNull();
  });
  it('every comparison links only to comparisons that exist (REQ-149: dead links found by the simulation)', () => {
    const dead = new Set<string>();
    for (const p of basePaths(ADRUNNERS, true).filter((x) => x.startsWith('/compare/')).flatMap((x) => [x, `${x}/for/gyms`, `${x}/in/canada-ontario-toronto`]))
      for (const l of get(p)!.page.links.flatMap((g) => g.links)) if (l.href.startsWith('/compare/') && !get(l.href)) dead.add(l.href);
    expect([...dead]).toEqual([]);
  });
  it('two neighbours are one page, whichever way round', () => {
    const t = placeBySlug('canada-ontario-toronto')!;
    for (const { place: n } of placeIndex().nearby(t, 8)) { const x = get(`/compare/areas/${t.slug}/vs/${n.slug}`)!, y = get(`/compare/areas/${n.slug}/vs/${t.slug}`); if (y) expect([x.moved, y.moved].filter(Boolean)).toHaveLength(1); else expect(x.moved).toBeUndefined(); }
  });
  it('offers every page: each one stands once in the sitemap files, under its own address (almash REQ-134)', () => {
    const parts = gridParts(ADRUNNERS), n = gridCount(ADRUNNERS), bases = basePaths(ADRUNNERS), places = placeIndex().all.length;
    expect(parts.map((p) => p.name)).toEqual(['base', 'places', 'core', 'deep', 'for', 'areas']); expect(n).toBeGreaterThan(19_000_000); expect(n).toBeLessThan(5_000_000_000); expect(fileTotal(parts)).toBeLessThan(50_000);
    const uses = parts.find((p) => p.name === 'for')!.count / places; // every choice, with and without an advertiser, in every place
    expect(parts.find((p) => p.name === 'core')!.count + parts.find((p) => p.name === 'deep')!.count).toBe(bases.length * places); expect(parts[0]!.count).toBe(7 + bases.length + uses);
    expect(parts.find((p) => p.name === 'core')!.url(0)).toMatch(/\/in\/canada$/); expect(new Set(Array.from({ length: parts[0]!.count }, (_, i) => parts[0]!.url(i))).size).toBe(parts[0]!.count);
    for (const p of parts) for (let k = 0; k <= 60; k++) {
      const u = p.url(Math.min(p.count - 1, p.name === 'base' ? 7 + k * 91 : Math.floor((p.count * k) / 60))); if (u === null) { expect(p.name).toBe('areas'); continue; }
      const r = get(u); expect(r, u).not.toBeNull(); expect(r!.moved, u).toBeUndefined(); expect(r!.page.canonical, u).toBe(u);
    }
  });
  it('keeps sampled pages within the SEO rules, positive and free of dashes', () => {
    const bases = basePaths(ADRUNNERS); const places = ['', '/in/canada-ontario-toronto', '/in/canada', '/for/restaurants/in/canada-ontario-mississauga'];
    for (let i = 0; i < bases.length; i += 7) for (const pl of places) {
      if (pl.startsWith('/for') && bases[i]!.startsWith('/campaign/')) continue;
      const path = pl.startsWith('/for') ? (bases[i]!.startsWith('/for/') ? bases[i]! : `${bases[i]}${pl}`) : `${bases[i]}${pl}`;
      const r = get(path); expect(r, path).not.toBeNull(); const g = r!.page;
      expect(g.title.length, `${path} title`).toBeGreaterThanOrEqual(20); expect(g.title.length, `${path} title`).toBeLessThanOrEqual(60);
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
    const f = get('/services/print-only/flyers/in/canada-ontario-toronto'); expect(f?.page.h1).toBe('Flyer printing in Toronto, Ontario');
    expect(get('/services/distribution-only/door-hangers')?.page.h1).toBe('Door hanger delivery'); expect(get('/services/print-and-distribution/flyers')?.page.h1).toBe('Flyer printing and delivery');
  });
  it('never says coming soon inside the area we deliver to (almash REQ-012)', () => {
    for (const p of ['canada-ontario-toronto', 'canada-ontario-etobicoke', 'canada-ontario-south-parkdale', 'canada-ontario-etobicoke-west-mall', 'canada-ontario-centennial-scarborough', 'canada-ontario-bayview-village', 'canada-ontario-newtonbrook-west', 'canada-ontario-keswick', 'canada-ontario-georgetown', 'canada-ontario-bowmanville']) { const r = get(`/advertise/flyers/in/${p}`); expect(r, p).not.toBeNull(); expect(r!.page.lead, p).not.toMatch(/coming soon/); }
    for (const p of ['canada-ontario-parkdale', 'canada-ontario-hamilton', 'canada-ontario-barrie', 'canada-ontario-ottawa']) expect(get(`/advertise/flyers/in/${p}`)?.page.lead, p).toMatch(/coming soon/);
  });
  it('builds the campaign family: industry synonyms, services, scope, layout (REQ-025)', () => {
    const a = get('/campaign/restaurants/door-hangers/print-only'); expect(a?.moved).toBeUndefined();
    expect(a?.page.h1).toMatch(/restaurant door hangers, print only/i); expect(JSON.stringify(a?.page.sections)).toMatch(/hands them back/);
    const syn = get('/campaign/pizzeria/handbills/distribution-only'); expect(syn?.moved).toBe('/campaign/restaurants/flyers/distribution-only');
    expect(JSON.stringify(syn?.page.sections)).toMatch(/already printed/);
    expect(get('/campaign/roofing/flyers/print-and-distribution/full-campaign')).not.toBeNull(); expect(get('/campaign/roofing/flyers/print-and-distribution/full-campaign/full-sheet-both-sides')).toBeNull();
    expect(get('/campaign/roofing/flyers/nope')).toBeNull();
    expect(get('/campaign/roofing/flyers/print-only/for/gyms')).toBeNull();
    // scope is a page level again (5B cap); layout stays data
    expect(get('/campaign/roofing/flyers/print-only/full-campaign/in/canada-ontario-toronto')).not.toBeNull();
    expect(get("/campaign/roofing/flyers/print-only")?.page.links.flatMap((l) => l.links).some((l) => l.href.includes("/for/"))).toBe(false);
  });
  it('gives every page of one place a title and a description of its own', () => {
    const uses = gridParts(ADRUNNERS).find((p) => p.name === 'for')!, n = uses.count / placeIndex().all.length;
    const heads = [...basePaths(ADRUNNERS), ...Array.from({ length: n }, (_, i) => uses.url(i)!.replace(/\/in\/.*$/, ''))];
    const long = placeIndex().all.reduce((x, y) => (y.name.length > x.name.length ? y : x)).slug;
    const twice: string[] = [];
    for (const at of ['', '/in/canada', '/in/canada-ontario-toronto', '/in/canada-alberta-fairview', `/in/${long}`]) {
      const title = new Map<string, string>(), h1 = new Map<string, string>();
      for (const h of heads) { const g = get(`${h}${at}`)!.page; if (title.has(g.title)) twice.push(`${h}${at}: ${g.title}`); if (h1.has(g.h1)) twice.push(`${h}${at}: ${g.h1}`); title.set(g.title, h); h1.set(g.h1, h); }
    }
    expect(twice).toEqual([]);
  }, 30_000);
  it('shows only real data cards on a page (REQ-081/082)', () => {
    expect(boardForPath('/campaign')).toBeNull();
    const b = boardForPath('/campaign/restaurants/door-hangers/print-only/in/canada-ontario-toronto')!;
    const ids = b.sections.map((x) => x.id);
    expect(ids).toEqual(['dwellings', 'nearby', 'bylaws', 'mailboxes', 'industry']); // what this page is about; the place's other facts stand once, on its own page (REQ-112)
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
    expect(ids).not.toContain('cultural-calendar'); expect(ids).toContain('mailboxes');
    // the dataset cites Toronto's own by-law page; a place with no cited page shows no card
    expect(b.sections.find((x) => x.id === 'bylaws')?.links?.[0]?.href).toMatch(/^https:\/\/www\.toronto\.ca\//);
    expect(boardForPath('/advertise/flyers/in/canada-ontario-ottawa')!.sections.map((x) => x.id)).toContain('bylaws'); expect(boardForPath('/advertise/flyers/in/canada')!.sections.map((x) => x.id)).not.toContain('bylaws');
  });
});
