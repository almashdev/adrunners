import 'server-only';
import type { SitemapUrl } from '@almash/kit/seo';
import { BLOG_FEED, cleanPosts } from '@/lib/blog';
import { rpc } from './db';
import { seoIndexable } from './seo-pages';
import { siteData } from './site';
import { foundUrls } from './found';
import { publishedNotes } from './notes';
import { livePages } from './staff-pages';
import { NOTES_PATH } from '@/features/notes/config';

// Every indexable public page with its own content date. The service pages are listed from the database; the grid has files of its own (/sitemap-grid.xml).
export const FIXED_PAGES = ['/', '/areas', '/pricing', '/bundles', '/how-it-works', '/about', '/faq', '/guide', '/request', '/design', '/contact', '/blog', '/careers', '/deliver', '/partners', '/privacy', '/terms', '/cancellation'] as const;

export async function sitemapUrls(): Promise<SitemapUrl[]> {
  // the service pages keep their last good list (sharedRead); with none at all the sitemap fails rather than leave them out
  const [site, terms, gated, posts] = await Promise.all([siteData(), rpc<Array<{ slug: string }>>('seo_terms_json'), seoIndexable(),
    fetch(BLOG_FEED, { signal: AbortSignal.timeout(4000), cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).then((d) => cleanPosts<{ slug: string; published_at?: string }>(Array.isArray(d) ? d : d?.posts)).catch(() => [])]);
  const [notes, people, found] = await Promise.all([publishedNotes(), livePages().catch(() => []), gated.length ? [] : foundUrls().catch(() => [])]);   // found pages matter only while an Admin keeps the service pages out (REQ-112)
  const noteUrls: SitemapUrl[] = notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : [];
  return [
    ...FIXED_PAGES.map((path) => ({ path })), ...(site.settings.gift_cards_on === true ? [{ path: '/gift-cards' }] : []), ...(site.settings.reviews_shown === true ? [{ path: '/reviews' }] : []),
    ...site.areas.map((a) => ({ path: `/areas/${a.slug}`, lastmod: a.updated_at })),
    ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.published_at && !Number.isNaN(Date.parse(p.published_at)) ? p.published_at : null })),
    ...people.filter((p) => !p.domain).map((p) => ({ path: `/p/${p.handle}`, lastmod: p.updated_at })),
    ...noteUrls,
    { path: '/distribution' }, ...terms.map((t) => ({ path: `/distribution/${t.slug}` })),
    ...gated.map((g) => ({ path: g.path, lastmod: g.lastmod })),
    ...found.map((path) => ({ path }))
  ];
}
