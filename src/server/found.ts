import 'server-only';
import { earnedPages } from '@almash/kit/seo';
import { rpc } from './db';
import { seoPage } from './seo-pages';

/** Pages people found in search (almash REQ-112, app.seo_earned): they stay there even while an Admin keeps the service pages out. The grid pages are all offered (REQ-134), so they need no look here. */
export const found = earnedPages({ load: () => rpc<string[]>('seo_earned_paths') });

/** The page is kept back (an Admin turned the service pages off), and still answers at this address by itself: none that is gone, moved or listed already. */
async function stands(path: string): Promise<boolean> {
  const [, , service = '', place = '', ...rest] = path.split('/'); if (!place || rest.length) return false;
  const p = await seoPage(service, place);
  return !!p && !p.redirect && !p.indexable && path === `/distribution/${p.term.slug}/${p.area.page_slug ?? p.area.slug}`;
}
/** The found pages for the sitemap, the most found first. */
export async function foundUrls(): Promise<string[]> {
  const list = (await found.list()).filter((p) => p.startsWith('/distribution/')).slice(0, 1000), out: string[] = [];
  for (let i = 0; i < list.length; i += 20) {   // twenty at a time: the database serves people too
    const part = list.slice(i, i + 20), ok = await Promise.all(part.map((p) => stands(p).catch(() => false)));
    out.push(...part.filter((_, n) => ok[n]));
  }
  return out;
}
