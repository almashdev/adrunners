import { bylineOf } from '@almash/kit/blog/pages';
import { render } from '@almash/kit/guides';
import type { Block, Card, PageDoc } from '@/features/mobile/blocks';
import { htmlBlocks } from '@/features/mobile/html-blocks';
import { boardBlocks, faqBlocks } from '@/features/mobile/seo-blocks';
import { vizSections } from '@/features/seo/viz';
import { EXCLUSIVITY, FINAL_CTA, HOW_HEADER, HOW_STEPS, WHY_FEATURES, WHY_HEADER } from '@/features/site/home-copy';
import { NOTES } from '@/features/notes/config';
import { BLOG_FEED, cleanPosts, httpsOnly, postDate } from '@/lib/blog';
import { calendarDay } from '@/lib/clock';
import { sanitizeHtml } from '@/lib/sanitize-html';
import type { SiteArea } from '@/lib/site-types';
import { boardForPath } from '@/lib/seo-grid/board';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { resolve, type GridPage } from '@/lib/seo-grid/engine';
import { HUBS, hubGroups } from '@/lib/seo-grid/hubs';
import { rpc } from '../../db';
import { publishedNote, publishedNotes } from '../../notes';
import { seoIndexable, seoPage, type SeoPage } from '../../seo-pages';
import { siteData } from '../../site';
import { registerPage, type PageBuilder } from './registry';
import { areaMap, areasMap } from './area-geo';

// REQ-094 seo area: the programmatic pages (the SEO grid, distribution, areas), the notes and the blog as native blocks. Each builder
// reads the data the website page reads (same functions), so the two say the same. An unknown address answers null (404).

const runDate = (iso: string) => calendarDay(iso, true);

// ---- the SEO grid -------------------------------------------------------------------------------------------------------
type Source = { name: string; licence?: string };
export function gridDoc(page: GridPage, tag: string, board: { sections: Parameters<typeof boardBlocks>[0]; sources: Source[] } | null): PageDoc {
  const blocks: Block[] = [
    { kind: 'hero', eyebrow: tag, title: page.h1, lead: page.lead, ctas: [{ label: page.cta.label, href: page.cta.href }] },
    ...boardBlocks([...vizSections(page), ...(board?.sections ?? [])]),
    ...faqBlocks(page.faqs)
  ];
  if (page.credit) blocks.push({ kind: 'text', text: page.credit, quiet: true });
  if (board && board.sources.length) blocks.push({ kind: 'text', text: `Sources: ${board.sources.map((s) => `${s.name}${s.licence ? ` (${s.licence})` : ''}`).join('; ')}.`, quiet: true });
  return { path: page.path, title: page.title, description: page.description, trail: page.trail, blocks };
}

const TAG = 'Ads and delivery';
const GRID_ROOTS = ['advertise', 'campaign', 'schedule', 'compare', 'for', 'in'] as const;
for (const root of GRID_ROOTS) {
  registerPage(`/${root}/[...slug]`, async ({ path }) => {
    const r = resolve(ADRUNNERS, path);
    if (!r) return null;
    const site = await siteData().catch(() => null);
    return gridDoc(r.page, TAG, boardForPath(r.page.path, site));
  });
  registerPage(`/${root}`, () => {
    const h = HUBS[root]!;
    const page: GridPage = { path: `/${root}`, canonical: `/${root}`, title: h.h1.length < 20 ? `${h.h1}: A Plain Guide` : h.h1, description: h.intro.slice(0, 160), h1: h.h1, lead: h.intro, trail: [['Home', '/'], [h.name]],
      sections: [], faqs: [], links: hubGroups(root), cta: { label: 'Get an estimate', href: '/request' }, facts: 0, credit: null };
    return gridDoc(page, TAG, null);
  });
}

// ---- distribution ---------------------------------------------------------------------------------------------------------
type Term = { slug: string; name: string; noun: string };
const terms = () => rpc<Term[]>('seo_terms_json');
const DIST = 'Distribution';

const hub: PageBuilder = async () => {
  const [ts, site] = await Promise.all([terms(), siteData()]);
  const blocks: Block[] = [{ kind: 'hero', eyebrow: DIST, title: 'Distribution services by area', lead: 'Every service runs on the same shared neighbourhood runs, one business per industry.' }];
  for (const t of ts) blocks.push({ kind: 'cards', items: [{ title: t.name, href: `/distribution/${t.slug}` }] }, { kind: 'links', items: site.areas.map((a) => ({ label: `${t.name} in ${a.name}`, href: `/distribution/${t.slug}/${a.slug}` })) });
  return { path: '/distribution', title: 'Flyer and Door Hanger Distribution', trail: [['Home', '/'], ['Distribution']], blocks };
};
registerPage('/distribution', hub);

registerPage('/distribution/[service]', async ({ params }) => {
  const t = (await terms()).find((x) => x.slug === params.service);
  if (!t) return null;
  const site = await siteData();
  return { path: `/distribution/${t.slug}`, title: `${t.name} in the GTA`, trail: [['Home', '/'], ['Distribution', '/distribution'], [t.name]], blocks: [
    { kind: 'hero', eyebrow: DIST, title: `${t.name} in the GTA`, lead: `Choose an area to see when your ${t.noun} can go out and how many slots are open.` },
    { kind: 'cards', items: site.areas.map((a): Card => ({ title: `${t.name} in ${a.name}`, href: `/distribution/${t.slug}/${a.slug}`, body: a.runs[0] ? `${a.runs[0].open_slots} slots open on the next run` : 'Ask for the next run date' })) }] };
});

const slugOf = (p: SeoPage) => p.area.page_slug ?? p.area.slug;
const nameOf = (p: SeoPage) => p.place?.name ?? p.area.name;
const fact = (p: SeoPage, key: string) => p.facts.find((f) => f.key === key)?.value;
/** Questions answered with this page's own numbers only (the same words as the website page). */
export function questions(p: SeoPage) {
  const out: Array<{ question: string; answer: string }> = [];
  if (!p.served) return out;
  out.push({ question: `How much does ${p.term.name.toLowerCase()} cost in ${p.area.name}?`, answer: `Delivery in ${p.area.name} is ${fact(p, 'price_per_1000')} per 1,000 doors. Printing is priced per piece on top, and booking both together takes the bundle discount off.` });
  if (p.run) out.push({ question: `When is the next run in ${p.area.name}?`, answer: `The next run goes out on ${runDate(p.run.run_date)}. ${p.run.open_slots} of ${p.run.capacity} advertiser slots are open.` });
  if (fact(p, 'households')) out.push({ question: `How many households can I reach in ${p.area.name}?`, answer: `${p.area.name} has ${fact(p, 'households')} households${p.data_source ? ` (${p.data_source})` : ''}.` });
  if (fact(p, 'fsas')) out.push({ question: `Which postal areas does the ${p.area.name} run cover?`, answer: `The run covers these postal areas: ${fact(p, 'fsas')}.` });
  return out;
}

registerPage('/distribution/[service]/[place]', async ({ params }) => {
  let p = await seoPage(params.service!, params.place!);
  if (p?.redirect) { const m = /^\/distribution\/([^/]+)\/([^/]+)$/.exec(p.redirect); p = m ? await seoPage(m[1]!, m[2]!) : null; }
  if (!p || p.redirect) return null;
  const path = `/distribution/${p.term.slug}/${slugOf(p)}`;
  const name = nameOf(p);
  const trail: PageDoc['trail'] = [['Home', '/'], ['Distribution', '/distribution'], [p.term.name, `/distribution/${p.term.slug}`], [name]];
  const title = `${p.term.name} in ${name}`;
  if (!p.served) {
    return { path, title, trail, blocks: [
      { kind: 'hero', eyebrow: name, title, lead: `We do not have a run in ${name} yet. Tell us you want one and we will write to you when a run opens.` },
      { kind: 'heading', level: 2, text: `Ask for a run in ${name}` },
      { kind: 'form', name: 'place-lead', props: { service: p.term.slug, place: slugOf(p), placeName: name, serviceName: p.term.name } },
      { kind: 'heading', level: 2, text: 'Where we deliver today' },
      { kind: 'links', items: p.nearby.map((x) => ({ label: `Door hanger campaigns in ${x.name}`, href: `/areas/${x.slug}` })) },
      { kind: 'cta', title: 'Open slots by area', ctas: [{ label: 'See open slots by area', href: '/areas' }] }] };
  }
  // An indexed page links only to pages that also pass the gate.
  const gated = new Set(p.indexable ? (await seoIndexable()).map((x) => x.path) : []);
  const linkable = (href: string) => !p.indexable || gated.has(href);
  const other = p.place && p.place.name !== p.area.name ? p.place.name : null;
  const qs = questions(p);
  const areaSlug = p.area.area_slug ?? p.area.slug;
  const blocks: Block[] = [
    { kind: 'hero', eyebrow: name, title, ...((other ? `${other} is covered by our ${p.area.name} run.` : p.area.intro) ? { lead: other ? `${other} is covered by our ${p.area.name} run.` : p.area.intro! } : {}) },
    { kind: 'heading', level: 2, text: `${p.area.name} at a glance` },
    { kind: 'stats', items: p.facts.map((f) => ({ label: f.label, value: f.key === 'next_run' && p.run ? runDate(p.run.run_date) : f.value })) }
  ];
  if (p.data_source) blocks.push({ kind: 'text', text: `Household figures: ${p.data_source}.`, quiet: true });
  blocks.push({ kind: 'heading', level: 2, text: `How a ${p.area.name} run works` },
    { kind: 'text', text: `Your ${p.term.noun} go out on a shared run with other local businesses, one business per industry, so yours is the only offer of its kind at the door.${p.run ? ` The next ${p.area.name} run is ${runDate(p.run.run_date)} and ${p.run.open_slots} of ${p.run.capacity} slots are open.` : ` Ask us for the next ${p.area.name} date.`}` });
  if (p.term.synonyms.length) blocks.push({ kind: 'text', text: `Also searched as: ${p.term.synonyms.map((x) => x.replace(/-/g, ' ')).join(', ')}.`, quiet: true });
  blocks.push(...faqBlocks(qs, `Questions about ${p.area.name}`));
  blocks.push({ kind: 'cta', title: p.run ? `Next run: ${runDate(p.run.run_date)}` : 'Ask for the next date', body: `${fact(p, 'price_per_1000')} per 1,000 doors delivered.`, ctas: [
    { label: `Request a slot in ${p.area.name}`, href: `/request?area=${areaSlug}${p.run ? `&run=${p.run.id}` : ''}` }, { label: 'Open the price calculator', href: '/#calculator', kind: 'quiet' }] });
  blocks.push({ kind: 'links', title: `More in ${p.area.name}`, items: [{ label: `Door hanger campaigns in ${p.area.name}`, href: `/areas/${areaSlug}` },
    ...p.siblings.filter((x) => linkable(`/distribution/${x.slug}/${slugOf(p)}`)).map((x) => ({ label: `${x.name} in ${name}`, href: `/distribution/${x.slug}/${slugOf(p)}` }))] });
  const near = p.nearby.filter((x) => x.slug !== slugOf(p) && linkable(`/distribution/${p.term.slug}/${x.slug}`)).slice(0, 6);
  if (near.length) blocks.push({ kind: 'links', title: `${p.term.name} nearby`, items: near.map((x) => ({ label: `${p.term.name} in ${x.name}`, href: `/distribution/${p.term.slug}/${x.slug}` })) });
  return { path, title, trail, blocks };
});

// ---- areas ------------------------------------------------------------------------------------------------------------------
export function runCards(area: Pick<SiteArea, 'slug' | 'name' | 'runs'>): Block[] {
  if (!area.runs.length) return [{ kind: 'text', text: `No run dates are set for ${area.name} yet.`, quiet: true }, { kind: 'links', items: [{ label: 'Ask us for the next date', href: `/request?area=${area.slug}` }] }];
  return [{ kind: 'cards', items: area.runs.map((r): Card => ({ title: runDate(r.run_date), badge: r.open_slots > 0 ? `Request a slot on ${runDate(r.run_date)}` : undefined,
    body: r.open_slots > 0 ? `${r.open_slots} of ${r.capacity} slots open` : 'This run is full. Pick another date.', ...(r.open_slots > 0 ? { href: `/request?area=${area.slug}&run=${r.id}` } : {}) })) }];
}

registerPage('/areas', async () => {
  const site = await siteData();
  const blocks: Block[] = [{ kind: 'hero', eyebrow: 'Coverage', title: 'Areas and open slots', lead: 'Each area has one shared run a month. Each run takes one business per industry, so your offer is the only one of its kind at the door.' }];
  const all = areasMap(site.areas);
  if (all) blocks.push(all);
  for (const a of site.areas) blocks.push({ kind: 'cards', items: [{ title: a.name, body: a.intro, href: `/areas/${a.slug}` }] }, ...runCards(a));
  blocks.push({ kind: 'cta', title: 'Your area is not listed?', body: 'We add areas often.', ctas: [{ label: 'Ask about your area', href: '/contact' }] });
  return { path: '/areas', title: 'Areas We Deliver To in the GTA', description: 'See every area AdRunners delivers door hangers and flyers to in the Greater Toronto Area, with the next run dates and the slots still open.', trail: [['Home', '/'], ['Areas']], blocks };
});

registerPage('/areas/[slug]', async ({ params, origin }) => {
  const site = await siteData();
  const area = site.areas.find((a) => a.slug === params.slug);
  if (!area) return null;
  const blocks: Block[] = [
    { kind: 'hero', eyebrow: `${area.icon ? `${area.icon} ` : ''}${area.name}`, title: area.headline, lead: area.intro, ctas: [{ label: 'Start a Campaign', href: '/contact' }] },
    { kind: 'heading', level: 2, text: `Open runs in ${area.name}` },
    { kind: 'text', text: 'One business per industry on each run. Pick a date to ask for your slot.', quiet: true },
    ...runCards(area)
  ];
  const live = areaMap(area.name, () => undefined);
  if (live) blocks.push({ kind: 'heading', level: 3, text: 'Live map' }, live);
  if (area.map) {
    const src = `${origin}/area-map/${area.slug}?v=${area.map.v}`;
    const caption = area.map.label ?? `Streets our ${area.name} runs cover`;
    blocks.push({ kind: 'heading', level: 3, text: 'Coverage map' });
    if (area.map.type === 'application/pdf') blocks.push({ kind: 'links', items: [{ label: `Open the ${area.name} coverage map (PDF)`, href: src }] });
    else blocks.push({ kind: 'image', src, alt: `${area.name} coverage map: ${caption}`, ratio: 4 / 3 });
    blocks.push({ kind: 'text', text: caption, quiet: true });
  }
  const others = site.areas.filter((a) => a.slug !== area.slug);
  blocks.push({ kind: 'links', title: 'Other areas', items: [...others.map((a) => ({ label: a.name, href: `/areas/${a.slug}` })), { label: 'Door hanger and flyer pricing', href: '/pricing' }] });
  blocks.push({ kind: 'heading', level: 2, text: HOW_HEADER.title, eyebrow: HOW_HEADER.tag },
    { kind: 'cards', items: HOW_STEPS.map((s) => ({ title: s.title, body: s.body, icon: s.icon, badge: s.number })) },
    { kind: 'heading', level: 2, text: WHY_HEADER.title, eyebrow: WHY_HEADER.tag },
    { kind: 'cards', items: WHY_FEATURES.map((f) => ({ title: f.title, body: f.body, icon: f.icon })) },
    { kind: 'cta', title: `${EXCLUSIVITY.title}${EXCLUSIVITY.accent}`, body: EXCLUSIVITY.body, ctas: [{ label: EXCLUSIVITY.cta, href: '/contact' }] },
    { kind: 'list', style: 'checks', items: EXCLUSIVITY.points.map((x) => x.text) },
    { kind: 'cta', title: FINAL_CTA.title, body: FINAL_CTA.lead, ctas: [{ label: FINAL_CTA.primary, href: '/contact' }, { label: FINAL_CTA.second, href: '/#calculator', kind: 'quiet' }] });
  return { path: `/areas/${area.slug}`, title: area.meta_title, description: area.meta_description, trail: [['Home', '/'], ['Areas', '/areas'], [area.name]], blocks };
});

// ---- notes (the quiet blog) -----------------------------------------------------------------------------------------------------
const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso));

registerPage('/notes', async () => {
  const posts = await publishedNotes();
  return { path: '/notes', title: `Notes from ${NOTES.brandName}`, description: `How ${NOTES.brandName} works, written by the people who run it: the steps, the rules and the small details behind them.`, trail: [['Home', '/'], ['Notes']], blocks: [
    { kind: 'hero', title: `Notes from ${NOTES.brandName}` },
    ...(posts.length ? [{ kind: 'cards' as const, items: posts.map((p): Card => ({ title: p.title, body: p.description, badge: `${bylineOf(NOTES, p)}${p.publishedAt ? ` · ${day(p.publishedAt)}` : ''}`, href: `/notes/${p.slug}` })) }] : [])] };
});

registerPage('/notes/[slug]', async ({ params, origin }) => {
  const p = await publishedNote(params.slug!);
  if (!p) return null;
  return { path: `/notes/${p.slug}`, title: p.title, description: p.description, trail: [['Home', '/'], ['Notes', '/notes'], [p.title]], blocks: [
    { kind: 'hero', title: p.title, lead: `${bylineOf(NOTES, p)}${p.publishedAt ? ` · ${day(p.publishedAt)}` : ''}` },
    ...htmlBlocks(render(p.bodyMd, { idPrefix: 'b' }).html, origin)] };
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
  return { path: '/blog', title: 'Door Hanger Marketing Blog', description: 'Tips, insights, and updates on door hanger marketing and local advertising strategies for GTA businesses.', trail: [['Home', '/'], ['Blog']], blocks: [
    { kind: 'hero', eyebrow: 'Blog', title: 'Insights & Updates', lead: 'Tips, strategies, and updates on door hanger marketing and local advertising.' },
    ...(posts.length ? [{ kind: 'cards' as const, items: posts.map((p): Card => ({ title: p.title, body: p.excerpt || undefined, image: p.featured_image_url ?? undefined, badge: postDate(p.published_at, 'MMM d, yyyy') || undefined, href: `/blog/${p.slug}` })) }]
      : [{ kind: 'text' as const, text: 'No posts yet. Check back soon.', quiet: true }])] };
});

registerPage('/blog/[slug]', async ({ params, origin }) => {
  const p = await feedPost(params.slug!);
  if (!p) return null;
  const body = htmlBlocks(sanitizeHtml(p.content_html), origin);
  return { path: `/blog/${p.slug}`, title: `${String(p.title).slice(0, 42)} | AdRunners Blog`, description: String(p.meta_description ?? p.excerpt ?? '').slice(0, 160), trail: [['Home', '/'], ['Blog', '/blog'], [p.title]], blocks: [
    { kind: 'hero', eyebrow: postDate(p.published_at, 'MMMM d, yyyy') || undefined, title: p.title, lead: p.excerpt || undefined, ...(p.featured_image_url ? { image: p.featured_image_url, alt: p.title } : {}) },
    ...body, { kind: 'links', items: [{ label: 'All Posts', href: '/blog' }] }] };
});

