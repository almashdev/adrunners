import 'server-only';
import type { SitemapUrl } from '@almash/kit/seo';
import { BLOG_FEED, cleanPosts } from '@/lib/blog';
import { seoIndexable } from './seo-pages';
import { siteData } from './site';
import { foundUrls } from './found';
import { publishedNotes } from './notes';
import { livePages } from './staff-pages';
import { NOTES_PATH } from '@/features/notes/config';

// Every indexable public page with its own content date. The service pages are listed from the database; the grid has files of its own (/sitemap-grid.xml).
export const FIXED_PAGES = ['/', '/areas', '/pricing', '/bundles', '/how-it-works', '/about', '/faq', '/guide', '/request', '/design', '/contact', '/blog', '/careers', '/deliver', '/partners', '/privacy', '/terms', '/cancellation'] as const;

export async function sitemapUrls(): Promise<SitemapUrl[]> {
  const [site, gated, posts] = await Promise.all([siteData(), seoIndexable().catch(() => []),
    fetch(BLOG_FEED, { signal: AbortSignal.timeout(4000), cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).then((d) => cleanPosts<{ slug: string; published_at?: string }>(Array.isArray(d) ? d : d?.posts)).catch(() => [])]);
  const [notes, people, found] = await Promise.all([publishedNotes(), livePages().catch(() => []), foundUrls().catch(() => [])]);
  const noteUrls: SitemapUrl[] = notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : [];
  const hubs = new Set<string>();   // empty only while an Admin keeps the service pages out
  for (const g of gated) { hubs.add('/distribution'); hubs.add(g.path.split('/').slice(0, 3).join('/')); }
  return [
    ...FIXED_PAGES.map((path) => ({ path })),
    ...site.areas.map((a) => ({ path: `/areas/${a.slug}`, lastmod: a.updated_at })),
    ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.published_at && !Number.isNaN(Date.parse(p.published_at)) ? p.published_at : null })),
    ...people.filter((p) => !p.domain).map((p) => ({ path: `/p/${p.handle}`, lastmod: p.updated_at })),
    ...noteUrls,
    ...[...hubs].map((path) => ({ path })),
    ...gated.map((g) => ({ path: g.path, lastmod: g.lastmod })),
    ...found.map((path) => ({ path }))   // found pages stay in while an Admin keeps the rest out (REQ-112)
  ];
}
