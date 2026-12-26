import 'server-only';
import { earnedPages } from '@almash/kit/seo';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { resolve } from '@/lib/seo-grid/engine';
import { rpc } from './db';
import { seoPage } from './seo-pages';

/** Pages people found in search (almash REQ-112, app.seo_earned): the gate that keeps weak pages out of search never hides them. */
export const found = earnedPages({ load: () => rpc<string[]>('seo_earned_paths') });

const FAMILY = /^\/(advertise|schedule|services|campaign|compare|for|in|distribution)\/./;
/** The page is weak, and still answers at this address by itself: none that is gone, moved or written another way, and none a sitemap lists already. */
async function stands(path: string): Promise<boolean> {
  if (!path.startsWith('/distribution/')) { const r = resolve(ADRUNNERS, path); return !!r && !r.index && r.page.canonical === path && r.page.path === path; }
  const [, , service = '', place = '', ...rest] = path.split('/'); if (!place || rest.length) return false;
  const p = await seoPage(service, place);
  return !!p && !p.redirect && p.served && !p.indexable && path === `/distribution/${p.term.slug}/${p.area.page_slug ?? p.area.slug}`;
}
/** The found pages for the sitemap, the most found first. */
export async function foundUrls(): Promise<string[]> {
  const list = (await found.list()).filter((p) => FAMILY.test(p)).slice(0, 1000), out: string[] = [];
  for (let i = 0; i < list.length; i += 20) {   // twenty at a time: the database serves people too
    const part = list.slice(i, i + 20), ok = await Promise.all(part.map((p) => stands(p).catch(() => false)));
    out.push(...part.filter((_, n) => ok[n]));
  }
  return out;
}
