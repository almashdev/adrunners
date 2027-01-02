import { bylineOf } from '@almash/kit/blog/pages';
import { render } from '@almash/kit/guides';
import { bullets, card, cards, cta, custom, h2, h3, hero, links, p, page, type Block, type CardItem, type ViewDoc } from '@/features/mobile/view';
import { htmlBlocks } from '@/features/mobile/html-blocks';
import { boardBlocks, faqBlocks } from '@/features/mobile/seo-blocks';
import { vizLinks, vizSections } from '@/features/seo/viz';
import { EXCLUSIVITY, FINAL_CTA, HOW_HEADER, HOW_STEPS, WHY_FEATURES, WHY_HEADER } from '@/features/site/home-copy';
import { NOTES } from '@/features/notes/config';
import { BLOG_FEED, cleanPosts, httpsOnly, postDate } from '@/lib/blog';
import { calendarDay } from '@/lib/clock';
import { sanitizeHtml } from '@/lib/sanitize-html';
import { coverLine, coverQuestion } from '@/lib/seo-cover';
import type { SiteArea } from '@/lib/site-types';
import { areaLinks, withRunLinks } from '@/lib/seo-grid/area-links';
import { boardForPath } from '@/lib/seo-grid/board';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { resolve, type GridPage } from '@/lib/seo-grid/engine';
import { HUBS, hubGroups } from '@/lib/seo-grid/hubs';
import { rpc } from '../../db';
import { publishedNote, publishedNotes } from '../../notes';
import { seoPage, type SeoPage } from '../../seo-pages';
import { siteData } from '../../site';
import { perThousand } from '@/lib/pricing';
import { registerPage, type PageBuilder } from './registry';
import { areaMap, areasMap } from './area-geo';

// REQ-094 seo area: the programmatic pages (the SEO grid, distribution, areas), the notes and the blog as native blocks. Each builder
// reads the data the website page reads (same functions), so the two say the same. An unknown address answers null (404).

const runDate = (iso: string) => calendarDay(iso, true);

// ---- the SEO grid -------------------------------------------------------------------------------------------------------
type Source = { name: string; licence?: string };
export function gridDoc(pg: GridPage, tag: string, board: { sections: Parameters<typeof boardBlocks>[0]; sources: Source[] } | null): ViewDoc {
  const blocks: Block[] = [
    hero(tag, pg.h1, pg.lead, [{ label: pg.cta.label, href: pg.cta.href }]),
    ...boardBlocks([...vizSections(pg), ...(board?.sections ?? []), ...vizLinks(pg)]),
    ...faqBlocks(pg.faqs)
  ];
  if (pg.credit) blocks.push(p(pg.credit));
  if (board && board.sources.length) blocks.push(p(`Sources: ${board.sources.map((s) => `${s.name}${s.licence ? ` (${s.licence})` : ''}`).join('; ')}.`));
  return page(pg.path, pg.trail ?? [], blocks);
}

const TAG = 'Ads and delivery';
const GRID_ROOTS = ['advertise', 'campaign', 'schedule', 'services', 'compare', 'for', 'in'] as const;
for (const root of GRID_ROOTS) {
  registerPage(`/${root}/*`, async ({ path }) => {
    const r = resolve(ADRUNNERS, path);
    if (!r) return null;
    const site = await siteData().catch(() => null);
    return gridDoc(withRunLinks(r.page, site?.areas ?? []), TAG, boardForPath(r.page.path, site));
  });
  registerPage(`/${root}`, () => {
    const h = HUBS[root]!;
    const pg: GridPage = { path: `/${root}`, canonical: `/${root}`, title: h.h1.length < 20 ? `${h.h1}: A Plain Guide` : h.h1, description: h.intro, h1: h.h1, lead: h.intro, trail: [['Home', '/'], [h.name]],
      sections: [], faqs: [], links: hubGroups(root), cta: { label: 'Get an estimate', href: '/request' }, facts: 0, credit: null };
    return gridDoc(pg, TAG, null);
  });
}

// ---- distribution ---------------------------------------------------------------------------------------------------------
type Term = { slug: string; name: string; noun: string };
const terms = () => rpc<Term[]>('seo_terms_json');
const DIST = 'Distribution';

const hub: PageBuilder = async () => {
  const [ts, site] = await Promise.all([terms(), siteData()]);
  const blocks: Block[] = [hero(DIST, 'Distribution services by area', 'Every service runs on the same shared neighbourhood runs, one business per industry.')];
  for (const t of ts) blocks.push(card({ title: t.name, href: `/distribution/${t.slug}` }), links(site.areas.map((a) => ({ label: `${t.name} in ${a.name}`, href: `/distribution/${t.slug}/${a.slug}` }))));
  return page('/distribution', [['Home', '/'], ['Distribution']], blocks);
};
registerPage('/distribution', hub);

registerPage('/distribution/:service', async ({ params }) => {
  const t = (await terms()).find((x) => x.slug === params.service);
  if (!t) return null;
  const site = await siteData();
  const price = perThousand(site);
  return page(`/distribution/${t.slug}`, [['Home', '/'], ['Distribution', '/distribution'], [t.name]], [
    hero(DIST, `${t.name} in the GTA`, `Choose an area to see when your ${t.noun} can go out and how many slots are open.`),
    ...cards(site.areas.map((a): CardItem => ({ title: `${t.name} in ${a.name}`, href: `/distribution/${t.slug}/${a.slug}`, body: `Delivery alone ${price(a.name)} per 1,000 doors. ${a.runs[0] ? `${a.runs[0].open_slots} slots open on the next run` : 'Ask for the next run date'}` })))]);
});

const slugOf = (p: SeoPage) => p.area.page_slug ?? p.area.slug;
const nameOf = (p: SeoPage) => p.place?.name ?? p.area.name;
const fact = (p: SeoPage, key: string) => p.facts.find((f) => f.key === key)?.value;
/** Questions answered with this page's own numbers only (the same words as the website page). */
export function questions(p: SeoPage) {
  const out: Array<{ question: string; answer: string }> = [];
  if (!p.served) return out;
  out.push(...coverQuestion(p));
  out.push({ question: `How much does ${p.term.name.toLowerCase()} cost in ${p.area.name}?`, answer: `Delivery in ${p.area.name} is ${fact(p, 'price_per_1000')} per 1,000 doors. Printing is priced per piece on top, and booking both together takes the bundle discount off.` });
  if (p.run) out.push({ question: `When is the next run in ${p.area.name}?`, answer: `The next run goes out on ${runDate(p.run.run_date)}. ${p.run.open_slots} of ${p.run.capacity} advertiser slots are open.` });
  if (fact(p, 'households')) out.push({ question: `How many households can I reach in ${p.area.name}?`, answer: `${p.area.name} has ${fact(p, 'households')} households${p.data_source ? ` (${p.data_source})` : ''}.` });
  if (fact(p, 'fsas')) out.push({ question: `Which postal areas does the ${p.area.name} run cover?`, answer: `The run covers these postal areas: ${fact(p, 'fsas')}.` });
  return out;
}

registerPage('/distribution/:service/:place', async ({ params }) => {
  let pg = await seoPage(params.service!, params.place!);
  if (pg?.redirect) { const m = /^\/distribution\/([^/]+)\/([^/]+)$/.exec(pg.redirect); pg = m ? await seoPage(m[1]!, m[2]!) : null; }
  if (!pg || pg.redirect) return null;
  const path = `/distribution/${pg.term.slug}/${slugOf(pg)}`;
  const name = nameOf(pg);
  const steps: Array<[string, string?]> = [['Home', '/'], ['Distribution', '/distribution'], [pg.term.name, `/distribution/${pg.term.slug}`], [name]];
  const title = `${pg.term.name} in ${name}`;
  if (!pg.served) {
    return page(path, steps, [
      hero(name, title, `We do not have a run in ${name} yet. Tell us you want one and we will write to you when a run opens.`),
      h2(`Ask for a run in ${name}`),
      custom('place-lead', { service: pg.term.slug, place: slugOf(pg), placeName: name, serviceName: pg.term.name }),
      h2('Where we deliver today'),
      links(pg.nearby.map((x) => ({ label: `Door hanger and flyer campaigns in ${x.name}`, href: `/areas/${x.slug}` }))),
      cta('Open slots by area', undefined, [{ label: 'See open slots by area', href: '/areas' }])]);
  }
  const qs = questions(pg);
  const areaSlug = pg.area.area_slug ?? pg.area.slug;
  const lead = coverLine(pg) ?? pg.area.intro;
  const blocks: Block[] = [
    hero(name, title, lead ?? undefined),
    h2(`${pg.area.name} at a glance`),
    { t: 'stats', items: pg.facts.map((f) => ({ label: f.label, value: f.key === 'next_run' && pg.run ? runDate(pg.run.run_date) : f.value })) }
  ];
  if (pg.data_source) blocks.push(p(`Household figures: ${pg.data_source}.`));
  blocks.push(h2(`How runs work in ${pg.area.name}`),
    p(`Your ${pg.term.noun} go out on a shared run with other local businesses, one business per industry, so yours is the only offer of its kind at the door.${pg.run ? ` The next ${pg.area.name} run is ${runDate(pg.run.run_date)} and ${pg.run.open_slots} of ${pg.run.capacity} slots are open.` : ` Ask us for the next ${pg.area.name} date.`}`, false));
  if (pg.term.synonyms.length) blocks.push(p(`Also searched as: ${pg.term.synonyms.map((x) => x.replace(/-/g, ' ')).join(', ')}.`));
  blocks.push(...faqBlocks(qs, `Questions about ${pg.area.name}`));
  blocks.push(cta(pg.run ? `Next run: ${runDate(pg.run.run_date)}` : 'Ask for the next date', `${fact(pg, 'price_per_1000')} per 1,000 doors delivered.`, [
    { label: `Request a slot in ${pg.area.name}`, href: `/request?area=${areaSlug}${pg.run ? `&run=${pg.run.id}` : ''}` }, { label: 'Open the price calculator', href: '/#calculator', kind: 'quiet' }]));
  blocks.push(links([{ label: `Door hanger and flyer campaigns in ${pg.area.name}`, href: `/areas/${areaSlug}` },
    ...pg.siblings.map((x) => ({ label: `${x.name} in ${name}`, href: `/distribution/${x.slug}/${slugOf(pg)}` })), ...areaLinks(pg.area.name)], `More in ${pg.area.name}`));
  const near = pg.nearby.filter((x) => x.slug !== slugOf(pg)).slice(0, 6);
  if (near.length) blocks.push(links(near.map((x) => ({ label: `${pg.term.name} in ${x.name}`, href: `/distribution/${pg.term.slug}/${x.slug}` })), `${pg.term.name} nearby`));
  return page(path, steps, blocks);
});

// ---- areas ------------------------------------------------------------------------------------------------------------------
export function runCards(area: Pick<SiteArea, 'slug' | 'name' | 'runs'>): Block[] {
  if (!area.runs.length) return [p(`No run dates are set for ${area.name} yet.`), links([{ label: 'Ask us for the next date', href: `/request?area=${area.slug}` }])];
  return cards(area.runs.map((r): CardItem => ({ title: runDate(r.run_date),
    body: r.open_slots > 0 ? `${r.open_slots} of ${r.capacity} slots open` : 'This run is full. Pick another date.', ...(r.open_slots > 0 ? { href: `/request?area=${area.slug}&run=${r.id}` } : {}) })));
}

registerPage('/areas', async () => {
  const site = await siteData();
  const blocks: Block[] = [hero('Coverage', 'Areas and open slots', 'Each area has one shared run a month. Each run takes one business per industry, so your offer is the only one of its kind at the door.')];
  const all = areasMap(site.areas);
  if (all) blocks.push(all);
  for (const a of site.areas) blocks.push(card({ title: a.name, body: a.intro, href: `/areas/${a.slug}` }), ...runCards(a));
  if (site.settings.run_news_open === true) blocks.push(links([{ label: 'Email me new dates', href: '/run-news' }]));
  blocks.push(cta('Your area is not listed?', 'We add areas often.', [{ label: 'Ask about your area', href: '/contact' }]));
  return page('/areas', [['Home', '/'], ['Areas']], blocks);
});

registerPage('/areas/:slug', async ({ params, origin }) => {
  const site = await siteData();
  const area = site.areas.find((a) => a.slug === params.slug);
  if (!area) return null;
  const blocks: Block[] = [
    hero(area.name, area.headline, area.intro, [{ label: 'Request a slot', href: `/request?area=${area.slug}` }, { label: 'See prices', href: '/pricing', kind: 'quiet' }]),
    h2(`Open runs in ${area.name}`),
    p('One business per industry on each run. Pick a date to ask for your slot.'),
    ...runCards(area), ...(site.settings.run_news_open === true ? [links([{ label: 'Email me new dates', href: `/run-news?area=${area.slug}` }])] : [])
  ];
  const live = areaMap(area.name, () => undefined);
  if (live) blocks.push(h3('Live map'), live);
  if (area.map) {
    const src = `${origin}/area-map/${area.slug}?v=${area.map.v}`;
    const caption = area.map.label ?? `Streets our ${area.name} runs cover`;
    blocks.push(h3('Coverage map'));
    if (area.map.type === 'application/pdf') blocks.push(links([{ label: `Open the ${area.name} coverage map (PDF)`, href: src }]));
    else blocks.push({ t: 'image', src, alt: `${area.name} coverage map: ${caption}`, ratio: 4 / 3 });
    blocks.push(p(caption));
  }
  const others = site.areas.filter((a) => a.slug !== area.slug);
  blocks.push(links([...others.map((a) => ({ label: a.name, href: `/areas/${a.slug}` })), { label: 'Door hanger and flyer pricing', href: '/pricing' }], 'Other areas'),
    links(areaLinks(area.name), `More about ${area.name}`),
    h2(HOW_HEADER.title, HOW_HEADER.tag), ...cards(HOW_STEPS.map((s) => ({ title: s.title, body: s.body, number: s.number }))),
    h2(WHY_HEADER.title, WHY_HEADER.tag), ...cards(WHY_FEATURES.map((f) => ({ title: f.title, body: f.body }))),
    cta(`${EXCLUSIVITY.title}${EXCLUSIVITY.accent}`, EXCLUSIVITY.body, [{ label: EXCLUSIVITY.cta, href: `/request?area=${area.slug}` }]),
    bullets(EXCLUSIVITY.points.map((x) => x.text), 'checks'),
    cta(FINAL_CTA.title, FINAL_CTA.lead, [{ label: FINAL_CTA.primary, href: `/request?area=${area.slug}` }, { label: FINAL_CTA.second, href: '/#calculator', kind: 'quiet' }]));
  return page(`/areas/${area.slug}`, [['Home', '/'], ['Areas', '/areas'], [area.name]], blocks);
});

// ---- notes (the quiet blog) -----------------------------------------------------------------------------------------------------
const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso));

registerPage('/notes', async () => {
  const posts = await publishedNotes();
  return page('/notes', [['Home', '/'], ['Notes']], [
    hero(undefined, `Notes from ${NOTES.brandName}`, posts.length ? undefined : 'No notes yet. The first one shows here when it is published.'),
    ...cards(posts.map((x): CardItem => ({ title: x.title, body: x.description, badge: `${bylineOf(NOTES, x)}${x.publishedAt ? ` · ${day(x.publishedAt)}` : ''}`, href: `/notes/${x.slug}` })))]);
});

registerPage('/notes/:slug', async ({ params, origin }) => {
  const n = await publishedNote(params.slug!);
  if (!n) return null;
  return page(`/notes/${n.slug}`, [['Home', '/'], ['Notes', '/notes'], [n.title]], [
    hero(undefined, n.title, `${bylineOf(NOTES, n)}${n.publishedAt ? ` · ${day(n.publishedAt)}` : ''}`),
    ...htmlBlocks(render(n.bodyMd, { idPrefix: 'b' }).html, origin)]);
});

// ---- blog (the Almash hub's article feed; untrusted, so checked and sanitised as the website page does) ----------------
interface Post { id: string; title: string; slug: string; excerpt: string; content_html: string; featured_image_url: string | null; og_image: string | null; meta_description: string | null; published_at: string }
async function feedPosts(): Promise<Post[]> {
  try {
    const res = await fetch(BLOG_FEED, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const data = await res.json();
    return cleanPosts<Post>(Array.isArray(data) ? data : (data.posts ?? []));
  } catch { return []; }
}
async function feedPost(slug: string): Promise<Post | null> {
  try {
    if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) return null;
    const res = await fetch(`${BLOG_FEED}&slug=${encodeURIComponent(slug)}`, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const data = await res.json();
    const post = Array.isArray(data) ? data[0] : (data.post ?? data);
    if (!post?.slug || typeof post.title !== 'string') return null;
    return { ...post, featured_image_url: httpsOnly(post.featured_image_url), og_image: httpsOnly(post.og_image) };
  } catch { return null; }
}

registerPage('/blog', async () => {
  const posts = await feedPosts();
  return page('/blog', [['Home', '/'], ['Blog']], [
    hero('Blog', 'Insights & Updates', 'Tips, strategies, and updates on door hanger marketing and local advertising.'),
    ...(posts.length ? cards(posts.map((x): CardItem => ({ title: x.title, body: x.excerpt || undefined, image: x.featured_image_url ?? undefined, badge: postDate(x.published_at, 'MMM d, yyyy') || undefined, href: `/blog/${x.slug}` })))
      : [p('No posts yet. Check back soon.')])]);
});

registerPage('/blog/:slug', async ({ params, origin }) => {
  const post = await feedPost(params.slug!);
  if (!post) return null;
  return page(`/blog/${post.slug}`, [['Home', '/'], ['Blog', '/blog'], [post.title]], [
    hero(postDate(post.published_at, 'MMMM d, yyyy') || undefined, post.title, post.excerpt || undefined, [], post.featured_image_url ? { image: post.featured_image_url, alt: post.title } : {}),
    ...htmlBlocks(sanitizeHtml(post.content_html), origin), links([{ label: 'All Posts', href: '/blog' }])]);
});
