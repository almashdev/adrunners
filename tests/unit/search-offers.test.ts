// REQ-012, REQ-070: every search page family keeps the full list of what AdRunners sells, and the families link each other.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { OFFERS } from '@/features/site/home-copy';
import { areaLinks, withRunLinks } from '@/lib/seo-grid/area-links';
import { boardForPath } from '@/lib/seo-grid/board';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { resolve } from '@/lib/seo-grid/engine';
import { HUBS } from '@/lib/seo-grid/hubs';
import { perThousand } from '@/lib/pricing';

vi.mock('server-only', () => ({}));
const src = (f: string) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
const site = (f: string) => src(`app/(site)/${f}`);
const pagesUnder = (dir: string): string[] => readdirSync(new URL(`../../src/app/(site)/${dir}`, import.meta.url), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? pagesUnder(`${dir}/${e.name}`) : e.name === 'page.tsx' ? [`${dir}/${e.name}`] : []));

describe('the offer list on search pages', () => {
  it('stands in the footer, and every frame a family uses ends in that footer', () => {
    expect(src('features/site/Footer.tsx')).toMatch(/OFFERS\.map\(/);
    expect(src('features/site/Page.tsx')).toMatch(/<Footer \/>/);
    expect(src('features/seo/GridPage.tsx')).toMatch(/<Page /);
    expect(src('features/seo/GridPage.tsx')).toMatch(/return <GridView /);
  });
  it('is on every page of every family', () => {
    const grid = Object.keys(HUBS);
    const files = [...grid, 'distribution', 'areas'].flatMap(pagesUnder).concat(['page.tsx', 'pricing/page.tsx', 'bundles/page.tsx', 'faq/page.tsx', 'how-it-works/page.tsx']);
    expect(files.length).toBeGreaterThanOrEqual(24);
    for (const f of files) expect(site(f), f).toMatch(/<(Page|GridView|HubView|Footer)[\s/>]/);
  });
  it('names each thing sold, and each grid address in it exists', () => {
    expect(OFFERS.map((o) => o.href)).toEqual(['/distribution/door-hangers', '/distribution/flyer-distribution', '/services/print-only', '/services/distribution-only', '/services/print-and-distribution', '/bundles', '/schedule', '/#web-support']);
    for (const o of OFFERS.filter((x) => x.href.startsWith('/services/'))) expect(resolve(ADRUNNERS, o.href), o.href).not.toBeNull();
  });
});

describe('links and facts between the families', () => {
  const areas = [{ slug: 'etobicoke', name: 'Etobicoke' }, { slug: 'oakville', name: 'Oakville' }];
  it('links a delivery area to its place page and the city by-law page, and back', () => {
    for (const a of areas) {
      const l = areaLinks(a.name);
      expect(resolve(ADRUNNERS, l[0]!.href), a.name).not.toBeNull();
      expect(l[1]!.href).toMatch(/^https:\/\//);
      const page = withRunLinks(resolve(ADRUNNERS, l[0]!.href)!.page, areas);
      expect(page.links[0]!.links.map((x) => x.href)).toContain(`/areas/${a.slug}`);
    }
    const other = resolve(ADRUNNERS, '/in/canada-ontario-ottawa')!.page;
    expect(withRunLinks(other, areas)).toBe(other);
  });
  it('shows the multi-slot savings of the setting on schedule pages, and nothing without them', () => {
    const rates = [{ kind: 'print_base', key: '5.5x8.5', value: 0.11 }, { kind: 'freq_mult', key: 'One-Time', value: 1 }];
    const data = (settings: Record<string, unknown>) => ({ settings, rates, areas: [], slot_types: [], industries: [] }) as never;
    const card = (s: Record<string, unknown>) => boardForPath('/schedule/flyers/monthly', data(s))!.sections.find((x) => x.id === 'prices-bundles');
    expect(card({ bundle_tiers: [[3, 1000], [2, 500]] })?.table?.rows).toEqual([['2 or more', '5 percent'], ['3 or more', '10 percent']]);
    expect(card({})).toBeUndefined();
  });
  it('says delivery per 1,000 doors to the cent, as the place pages do', () => {
    const price = perThousand({ settings: { dist_base_cents_per_door: 8 }, rates: [{ kind: 'freq_mult', key: 'One-Time', value: 1 }], areas: [{ name: 'Brampton', dist_mult: 0.97 }, { name: 'Oakville', dist_mult: 1.05 }] } as never);
    expect([price('Brampton'), price('Oakville')]).toEqual(['$77.60', '$84.00']);
  });
  it('states no rule of its own on the by-law card', () => {
    const card = boardForPath('/advertise/flyers/in/canada-ontario-etobicoke')!.sections.find((x) => x.id === 'bylaws')!;
    expect(card.paras).toEqual(["Etobicoke is part of a larger city. Check the city's own by-law page for any rule on flyers, door hangers or signs before you print."]);
  });
  it('gives each hub a description that is whole, between 70 and 160', () => {
    for (const [root, h] of Object.entries(HUBS)) { expect(h.intro.length, root).toBeGreaterThanOrEqual(70); expect(h.intro.length, root).toBeLessThanOrEqual(160); }
  });
});
