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
    expect(blocks[0]).toEqual({ t: 'h2', text: 'At a glance' });
    expect(blocks[1]).toMatchObject({ t: 'stats', items: [{ label: 'Population', value: '4,123', unit: 'people' }, { label: 'Position' }, { label: 'Tile' }] });
    expect(blocks.filter((b) => b.t === 'stats')).toHaveLength(1);
  });
  it('keeps the printed text of each bar, a short two-column table as facts and a wide table as a table', () => {
    expect(blocks).toContainEqual({ t: 'h3', text: 'Distance to nearby places' });
    expect(blocks).toContainEqual({ t: 'bars', items: [{ label: 'A', value: 0.5, text: 'under 1 km' }, { label: 'B', value: 12, text: '12 km' }] });
    expect(blocks).toContainEqual({ t: 'table', head: ['Item', 'Detail'], rows: [['Flyers: Format', 'One sheet'], ['Population', 'dup']] });
    expect(blocks).toContainEqual({ t: 'table', head: ['A', 'B', 'C'], rows: [['1', '2', '3']] });
    expect(blocks).toContainEqual({ t: 'timeline', items: [{ when: 'July 1', title: 'Canada Day' }] });
    expect(blocks.filter((b) => b.t === 'quiet').map((b) => (b as { text: string }).text)).toEqual(['Intro.', 'More.']);
  });
  it('lists questions', () => { expect(faqBlocks([{ question: 'Q?', answer: 'A.' }])).toEqual([{ t: 'h2', text: 'Questions' }, { t: 'faq', items: [{ q: 'Q?', a: 'A.' }] }]); expect(faqBlocks([])).toEqual([]); });
});

describe('article HTML as blocks', () => {
  const out = htmlBlocks('<h1>Top</h1><p>Hello <b>world</b> &amp; <a href="/pricing">pricing</a>.</p><script>alert(1)</script><ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol><img src="/img/a.jpg" alt="A"><img src="http://x.test/b.jpg"><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table><hr><h3>Small</h3>', 'https://adrunners.example.test');
  it('reads headings, text, lists, images, tables and rules', () => {
    expect(out).toEqual([
      { t: 'h2', text: 'Top' }, { t: 'p', text: 'Hello world & pricing.' }, { t: 'list', items: [{ id: '/pricingpricing', title: 'pricing', to: '/pricing' }] },
      { t: 'bullets', style: 'bullets', items: ['One', 'Two'] }, { t: 'steps', items: [{ title: 'First' }] },
      { t: 'image', src: 'https://adrunners.example.test/img/a.jpg', alt: 'A' }, { t: 'table', head: ['A', 'B'], rows: [['1', '2']] }, { t: 'divider' }, { t: 'h3', text: 'Small' }]);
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
  const unknown = (d: { blocks: Array<{ t: string }> }) => expect(d.blocks[0]).toMatchObject({ t: 'hero', title: 'That page was not found' });
  const crumbs = (d: { blocks: Array<{ t: string }> }) => d.blocks[0]!.t === 'rich' ? d.blocks.slice(1) : d.blocks;
  it('builds a grid page from the same code as the website and answers the 404 page for an unknown one', async () => {
    const want = resolve(ADRUNNERS, '/advertise/flyers')!.page;
    const doc = await buildPage('/advertise/flyers', 'https://adrunners.example.test');
    expect(crumbs(doc)[0]).toMatchObject({ t: 'hero', title: want.h1, lead: want.lead, ctas: [{ to: '/request' }] });
    expect(doc.blocks.some((b) => b.t === 'faq')).toBe(true);
    unknown(await buildPage('/advertise/not-a-thing', 'https://adrunners.example.test'));
    const placed = await buildPage('/advertise/door-hangers/in/canada-ontario-toronto', 'https://adrunners.example.test');
    expect(crumbs(placed)[0]).toMatchObject({ t: 'hero', eyebrow: 'Ads and delivery' });
    expect(placed.blocks.some((b) => b.t === 'stats')).toBe(true);
    expect(crumbs(await buildPage('/in/canada-ontario-toronto', 'https://adrunners.example.test'))[0]).toMatchObject({ t: 'hero' });
  });
  it('builds a hub with its links', async () => {
    const doc = await buildPage('/for', 'https://adrunners.example.test');
    expect(doc.blocks.some((b) => b.t === 'list')).toBe(true);
  });
  it('builds the areas pages from the site data', async () => {
    const list = await buildPage('/areas', 'https://x.test');
    expect(list.blocks.find((b) => b.t === 'card')).toMatchObject({ to: '/areas/mississauga', blocks: [{ t: 'h3', text: 'Mississauga' }, { t: 'quiet', text: 'A shared run each month.' }] });
    const one = await buildPage('/areas/mississauga', 'https://x.test');
    expect(crumbs(one)[0]).toMatchObject({ t: 'hero', title: 'Door hangers in Mississauga' });
    expect(one.blocks).toContainEqual({ t: 'image', src: 'https://x.test/area-map/mississauga?v=2', alt: 'Mississauga coverage map: Streets we cover', ratio: 4 / 3 });
    const runs = one.blocks.filter((b) => b.t === 'card').slice(0, 2) as Array<{ to?: string; blocks: Array<{ t: string; text?: string }> }>;
    expect(runs[0]).toMatchObject({ to: '/request?area=mississauga&run=r1', blocks: [{ t: 'badges' }, { t: 'h3', text: 'December 20, 2026' }, { t: 'quiet', text: '3 of 8 slots open' }] });
    expect(runs[1]!.blocks.at(-1)).toMatchObject({ text: 'This run is full. Pick another date.' }); expect(runs[1]!.to).toBeUndefined();
    unknown(await buildPage('/areas/nowhere', 'https://x.test'));
  });
  it('builds the distribution pages', async () => {
    const hub = await buildPage('/distribution', 'https://x.test');
    expect(hub.blocks.find((b) => b.t === 'list')).toMatchObject({ items: [{ title: 'Door hanger distribution in Mississauga', to: '/distribution/door-hanger-distribution/mississauga' }] });
    expect(crumbs(await buildPage('/distribution/door-hanger-distribution', 'https://x.test'))[0]).toMatchObject({ title: 'Door hanger distribution in the GTA' });
    unknown(await buildPage('/distribution/nope', 'https://x.test'));
    const served = await buildPage('/distribution/door-hanger-distribution/mississauga', 'https://x.test');
    expect(served.blocks.find((b) => b.t === 'stats')).toMatchObject({ items: [{ label: 'Price per 1,000 doors', value: '$95' }, { label: 'Next run', value: 'December 20, 2026' }] });
    expect(served.blocks.find((b) => b.t === 'panel' && b.title?.startsWith('Next run'))).toMatchObject({ title: 'Next run: December 20, 2026', blocks: [{ t: 'p' }, { to: '/request?area=mississauga&run=r1' }, { to: '/#calculator' }] });
    row = seoRow(false);
    const unserved = await buildPage('/distribution/door-hanger-distribution/mississauga', 'https://x.test');
    expect(unserved.blocks).toContainEqual({ t: 'custom', key: 'place-lead', props: { service: 'door-hanger-distribution', place: 'mississauga', placeName: 'Mississauga', serviceName: 'Door hanger distribution' } });
    row = null;
    unknown(await buildPage('/distribution/door-hanger-distribution/nowhere', 'https://x.test'));
  });
  it('builds the blog from the feed and drops a post that fails the checks', async () => {
    const feed = [{ id: '1', slug: 'first-post', title: 'First post', excerpt: 'Short.', content_html: '<p>Body <script>x</script>text</p><img src="https://img.example.test/a.jpg" alt="Pic">', featured_image_url: 'https://img.example.test/f.jpg', published_at: '2026-03-04T12:00:00Z' }, { id: '2', slug: 'Bad Slug', title: 'x' }];
    vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => (url.includes('slug=') ? feed[0] : feed) }));
    const list = await buildPage('/blog', 'https://x.test');
    expect(list.blocks.filter((b) => b.t === 'card')).toHaveLength(1);
    expect(list.blocks.find((b) => b.t === 'card')).toMatchObject({ to: '/blog/first-post', blocks: [{ t: 'image', src: 'https://img.example.test/f.jpg' }, { t: 'badges', items: [{ text: 'Mar 4, 2026' }] }, { t: 'h3', text: 'First post' }, { t: 'quiet', text: 'Short.' }] });
    const post = await buildPage('/blog/first-post', 'https://x.test');
    expect(crumbs(post)[0]).toMatchObject({ t: 'hero', title: 'First post', image: 'https://img.example.test/f.jpg', eyebrow: 'March 4, 2026' });
    expect(post.blocks).toContainEqual({ t: 'p', text: 'Body text' });
    expect(post.blocks).toContainEqual({ t: 'image', src: 'https://img.example.test/a.jpg', alt: 'Pic' });
    unknown(await buildPage('/blog/BAD', 'https://x.test'));
    vi.unstubAllGlobals();
  });
  it('answers the 404 page for a missing note', async () => { unknown(await buildPage('/notes/nope', 'https://x.test')); });
});
