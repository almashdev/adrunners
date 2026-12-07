import { describe, expect, it, vi } from 'vitest';
import type { VizSection } from '@almash/kit/seo-viz';
import { boardBlocks, faqBlocks } from '@/features/mobile/seo-blocks';
import { htmlBlocks } from '@/features/mobile/html-blocks';
import { readPlaceLead, SEO_ROUTES } from '@/features/mobile/routes-seo';
import { matchRoute } from '@/features/mobile/contract';

const area = { slug: 'mississauga', name: 'Mississauga', icon: null, headline: 'Door hangers in Mississauga', intro: 'A shared run each month.', meta_title: 'Mississauga Door Hangers', meta_description: 'Runs in Mississauga.', dist_mult: 1, households: 1000, updated_at: '2026-01-01',
  runs: [{ id: 'r1', run_date: '2026-12-20', capacity: 8, open_slots: 3, taken: [] }, { id: 'r2', run_date: '2027-01-20', capacity: 8, open_slots: 0, taken: [] }], map: { type: 'image/png' as const, label: 'Streets we cover', v: 2 } };
const seoRow = (served: boolean) => ({ term: { slug: 'door-hanger-distribution', name: 'Door hanger distribution', noun: 'door hangers', slot_type: null, synonyms: ['door-hanging'] },
  area: { slug: 'mississauga', name: 'Mississauga', intro: 'A shared run each month.', updated_at: '2026-01-01' }, served, place: null,
  facts: [{ key: 'price_per_1000', label: 'Price per 1,000 doors', value: '$95' }, { key: 'next_run', label: 'Next run', value: 'x' }], run: { id: 'r1', run_date: '2026-12-20', open_slots: 3, capacity: 8 },
  price_per_1000_cents: 9500, data_source: null, score: { facts: 2, needed: 2, has_run: true }, indexable: true, siblings: [], nearby: [{ slug: 'brampton', name: 'Brampton' }] });
let row: ReturnType<typeof seoRow> | null = seoRow(true);
vi.mock('@/server/site', () => ({ siteData: async () => ({ areas: [area], settings: {}, slot_types: [], industries: [], rates: [] }) }));
vi.mock('@/server/db', () => ({ rpc: async (fn: string) => (fn === 'seo_terms_json' ? [{ slug: 'door-hanger-distribution', name: 'Door hanger distribution', noun: 'door hangers' }] : null) }));
vi.mock('@/server/notes', () => ({ publishedNotes: async () => [], publishedNote: async () => null }));
vi.mock('@/server/seo-pages', () => ({ seoPage: async () => row, seoIndexable: async () => [{ path: '/distribution/door-hanger-distribution/mississauga', lastmod: '2026-01-01' }] }));
const { buildPage } = await import('@/server/mobile/pages/index');
await import('@/server/mobile/pages/seo');
const { resolve } = await import('@/lib/seo-grid/engine');
const { ADRUNNERS } = await import('@/lib/seo-grid/defs');

describe('the board as blocks', () => {
  const sections: VizSection[] = [
    { id: 'a', heading: 'About Test Town', paras: ['Intro.', 'More.'], stats: [{ value: '4,123', unit: 'people', label: 'Population', key: true }, { value: '43.7, -79.4', label: 'Position', key: true }, { value: '9', label: 'Tile', key: true }],
      chart: { caption: 'Distance to nearby places', bars: [{ label: 'A', value: 0.5, text: 'under 1 km' }, { label: 'B', value: 12, text: '12 km' }] }, links: [{ href: '/in/x', label: 'X' }] },
    { id: 'b', heading: 'Facts', paras: [], table: { head: ['Item', 'Detail'], rows: [['Flyers: Format', 'One sheet'], ['Population', 'dup']] }, timeline: [{ when: 'July 1', title: 'Canada Day' }] },
    { id: 'c', heading: 'Wide', paras: [], table: { head: ['A', 'B', 'C'], rows: [['1', '2', '3']] } }
  ];
  const blocks = boardBlocks(sections);
  it('puts three key tiles in one band and does not draw them twice', () => {
    expect(blocks[0]).toEqual({ kind: 'heading', level: 2, text: 'At a glance' });
    expect(blocks[1]).toMatchObject({ kind: 'stats', items: [{ label: 'Population', value: '4,123', unit: 'people' }, { label: 'Position' }, { label: 'Tile' }] });
    expect(blocks.filter((b) => b.kind === 'stats')).toHaveLength(1);
  });
  it('keeps the printed text of each bar, a short two-column table as facts and a wide table as a table', () => {
    expect(blocks).toContainEqual({ kind: 'bars', title: 'Distance to nearby places', items: [{ label: 'A', value: 0.5, text: 'under 1 km' }, { label: 'B', value: 12, text: '12 km' }] });
    expect(blocks).toContainEqual({ kind: 'table', head: ['Item', 'Detail'], rows: [['Flyers: Format', 'One sheet'], ['Population', 'dup']] });
    expect(blocks).toContainEqual({ kind: 'table', head: ['A', 'B', 'C'], rows: [['1', '2', '3']] });
    expect(blocks).toContainEqual({ kind: 'timeline', items: [{ when: 'July 1', title: 'Canada Day' }] });
    expect(blocks.filter((b) => b.kind === 'text').map((b) => (b as { text: string }).text)).toEqual(['Intro.', 'More.']);
  });
  it('lists questions', () => { expect(faqBlocks([{ question: 'Q?', answer: 'A.' }])).toEqual([{ kind: 'heading', level: 2, text: 'Questions' }, { kind: 'faq', items: [{ q: 'Q?', a: 'A.' }] }]); expect(faqBlocks([])).toEqual([]); });
});

describe('article HTML as blocks', () => {
  const out = htmlBlocks('<h1>Top</h1><p>Hello <b>world</b> &amp; <a href="/pricing">pricing</a>.</p><script>alert(1)</script><ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol><img src="/img/a.jpg" alt="A"><img src="http://x.test/b.jpg"><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table><hr><h3>Small</h3>', 'https://adrunners.example.test');
  it('reads headings, text, lists, images, tables and rules', () => {
    expect(out).toEqual([
      { kind: 'heading', level: 2, text: 'Top' }, { kind: 'text', text: 'Hello world & pricing.' }, { kind: 'links', items: [{ label: 'pricing', href: '/pricing' }] },
      { kind: 'list', style: 'bullets', items: ['One', 'Two'] }, { kind: 'list', style: 'steps', items: ['First'] },
      { kind: 'image', src: 'https://adrunners.example.test/img/a.jpg', alt: 'A' }, { kind: 'table', head: ['A', 'B'], rows: [['1', '2']] }, { kind: 'divider' }, { kind: 'heading', level: 3, text: 'Small' }]);
  });
  it('drops scripts and an image over plain http', () => { expect(JSON.stringify(out)).not.toContain('alert'); expect(JSON.stringify(out)).not.toContain('http://'); });
});

describe('the place-lead route', () => {
  it('is public, limited and matched by the contract', () => { expect(SEO_ROUTES[0]).toMatchObject({ method: 'POST', path: '/seo/place-lead', auth: 'public' }); expect(matchRoute('POST', '/seo/place-lead')?.route.path).toBe('/seo/place-lead'); });
  it('reads the body, caps it and names what is missing', () => {
    expect(readPlaceLead({ service: 'door-hanger-distribution', place: 'oakville', name: ' Ana Test ', email: 'ana@example.test', business: 'x'.repeat(500), consent: true })).toMatchObject({ ok: true, v: { name: 'Ana Test', consent: true } });
    expect(readPlaceLead({ service: 'a b', place: 'x' })).toEqual({ ok: false, message: 'That place was not found.' });
    expect(readPlaceLead({ service: 'door-hanger-distribution', place: 'oakville', name: '', email: 'no' })).toEqual({ ok: false, message: 'Still needed: your name, a valid email address.' });
  });
});

describe('the seo page builders', () => {
  it('builds a grid page from the same code as the website and answers null for an unknown one', async () => {
    const want = resolve(ADRUNNERS, '/advertise/flyers')!.page;
    const doc = await buildPage('/advertise/flyers', 'https://adrunners.example.test');
    expect(doc?.title).toBe(want.title);
    expect(doc?.blocks[0]).toMatchObject({ kind: 'hero', title: want.h1, lead: want.lead, ctas: [{ href: '/request' }] });
    expect(doc?.blocks.some((b) => b.kind === 'faq')).toBe(true);
    expect(await buildPage('/advertise/not-a-thing', 'https://adrunners.example.test')).toBeNull();
    const placed = await buildPage('/advertise/door-hangers/in/canada-ontario-toronto', 'https://adrunners.example.test');
    expect(placed?.blocks[0]).toMatchObject({ kind: 'hero', eyebrow: 'Ads and delivery' });
    expect(placed?.blocks.some((b) => b.kind === 'stats')).toBe(true);
    expect((await buildPage('/in/canada-ontario-toronto', 'https://adrunners.example.test'))?.blocks[0]).toMatchObject({ kind: 'hero' });
  });
  it('builds a hub with its links', async () => {
    const doc = await buildPage('/for', 'https://adrunners.example.test');
    expect(doc?.blocks.some((b) => b.kind === 'links')).toBe(true);
  });
  it('builds the areas pages from the site data', async () => {
    const list = await buildPage('/areas', 'https://x.test');
    expect(list?.blocks.find((b) => b.kind === 'cards')).toMatchObject({ items: [{ title: 'Mississauga', href: '/areas/mississauga' }] });
    const one = await buildPage('/areas/mississauga', 'https://x.test');
    expect(one?.blocks[0]).toMatchObject({ kind: 'hero', title: 'Door hangers in Mississauga' });
    expect(one?.blocks).toContainEqual({ kind: 'image', src: 'https://x.test/area-map/mississauga?v=2', alt: 'Mississauga coverage map: Streets we cover', ratio: 4 / 3 });
    const runs = one?.blocks.find((b) => b.kind === 'cards') as { items: Array<{ title: string; href?: string; body?: string }> };
    expect(runs.items[0]).toMatchObject({ title: 'December 20, 2026', body: '3 of 8 slots open', href: '/request?area=mississauga&run=r1' });
    expect(runs.items[1]).toMatchObject({ body: 'This run is full. Pick another date.' }); expect(runs.items[1]!.href).toBeUndefined();
    expect(await buildPage('/areas/nowhere', 'https://x.test')).toBeNull();
  });
  it('builds the distribution pages', async () => {
    const hub = await buildPage('/distribution', 'https://x.test');
    expect(hub?.blocks.find((b) => b.kind === 'links')).toMatchObject({ items: [{ label: 'Door hanger distribution in Mississauga', href: '/distribution/door-hanger-distribution/mississauga' }] });
    expect((await buildPage('/distribution/door-hanger-distribution', 'https://x.test'))?.blocks[0]).toMatchObject({ title: 'Door hanger distribution in the GTA' });
    expect(await buildPage('/distribution/nope', 'https://x.test')).toBeNull();
    const served = await buildPage('/distribution/door-hanger-distribution/mississauga', 'https://x.test');
    expect(served?.blocks.find((b) => b.kind === 'stats')).toMatchObject({ items: [{ label: 'Price per 1,000 doors', value: '$95' }, { label: 'Next run', value: 'December 20, 2026' }] });
    expect(served?.blocks.find((b) => b.kind === 'cta')).toMatchObject({ title: 'Next run: December 20, 2026', ctas: [{ href: '/request?area=mississauga&run=r1' }, { href: '/#calculator' }] });
    row = seoRow(false);
    const unserved = await buildPage('/distribution/door-hanger-distribution/mississauga', 'https://x.test');
    expect(unserved?.blocks).toContainEqual({ kind: 'form', name: 'place-lead', props: { service: 'door-hanger-distribution', place: 'mississauga', placeName: 'Mississauga', serviceName: 'Door hanger distribution' } });
    row = null;
    expect(await buildPage('/distribution/door-hanger-distribution/nowhere', 'https://x.test')).toBeNull();
  });
  it('builds the blog from the feed and drops a post that fails the checks', async () => {
    const feed = [{ id: '1', slug: 'first-post', title: 'First post', excerpt: 'Short.', content_html: '<p>Body <script>x</script>text</p><img src="https://img.example.test/a.jpg" alt="Pic">', featured_image_url: 'https://img.example.test/f.jpg', published_at: '2026-03-04T12:00:00Z' }, { id: '2', slug: 'Bad Slug', title: 'x' }];
    vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => (url.includes('slug=') ? feed[0] : feed) }));
    const list = await buildPage('/blog', 'https://x.test');
    expect(list?.blocks.find((b) => b.kind === 'cards')).toMatchObject({ items: [{ title: 'First post', href: '/blog/first-post', image: 'https://img.example.test/f.jpg', badge: 'Mar 4, 2026' }] });
    const post = await buildPage('/blog/first-post', 'https://x.test');
    expect(post?.blocks[0]).toMatchObject({ kind: 'hero', title: 'First post', image: 'https://img.example.test/f.jpg', eyebrow: 'March 4, 2026' });
    expect(post?.blocks).toContainEqual({ kind: 'text', text: 'Body text' });
    expect(post?.blocks).toContainEqual({ kind: 'image', src: 'https://img.example.test/a.jpg', alt: 'Pic' });
    expect(await buildPage('/blog/BAD', 'https://x.test')).toBeNull();
    vi.unstubAllGlobals();
  });
  it('answers null for a missing note', async () => { expect(await buildPage('/notes/nope', 'https://x.test')).toBeNull(); });
});
