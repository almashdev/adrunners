import { format } from 'date-fns';

// The blog reads the Almash hub's article feed (as the site did before). Everything from it is treated as untrusted:
// slugs are checked, image addresses must be https, and the article body goes through sanitizeHtml before it renders.
export const BLOG_FEED = process.env.BLOG_FEED_URL ?? 'https://almash.ca/api/blogs?source=adrunners';
export const httpsOnly = (u: unknown): string | null => (typeof u === 'string' && /^https:\/\/[a-z0-9.-]+\//i.test(u) ? u : null);
export function cleanPosts<T extends { slug?: unknown; title?: unknown; featured_image_url?: unknown; og_image?: unknown }>(posts: unknown): Array<T & { featured_image_url: string | null; og_image: string | null }> {
  if (!Array.isArray(posts)) return [];
  return (posts as T[]).filter((p) => p && typeof p.slug === 'string' && /^[a-z0-9][a-z0-9-]{0,119}$/.test(p.slug) && typeof p.title === 'string')
    .map((p) => ({ ...p, featured_image_url: httpsOnly(p.featured_image_url), og_image: httpsOnly(p.og_image) }));
}
/** A post date in words; empty when the feed sent no valid date (never a crash). */
export function postDate(v: unknown, pattern: string): string {
  const d = new Date(typeof v === 'string' ? v : NaN);
  return Number.isNaN(d.getTime()) ? '' : format(d, pattern);
}
