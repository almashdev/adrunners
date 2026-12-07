import type { PageDoc } from '@/features/mobile/blocks';
import { builders, matchPattern } from './register';

export { registerPage, matchPattern } from './register';
export type { PageBuilder, PageCtx } from './register';

const rank = (p: string) => p.split('/').filter(Boolean).reduce((n, s) => n + (s.startsWith('[...') ? 1 : s.startsWith('[') ? 10 : 100), 0);

/** The page for a path, or null when no builder knows it (the handler then answers not_found with the 404 page). */
export async function buildPage(path: string, origin: string, signedIn = false): Promise<PageDoc | null> {
  const ordered = [...builders].sort((a, b) => rank(b.pattern) - rank(a.pattern));
  for (const b of ordered) {
    const params = matchPattern(b.pattern, path);
    if (!params) continue;
    const doc = await b.build({ path, params, origin, signedIn });
    if (doc) return doc;
  }
  return null;
}

// Areas: add one import line per file here (each file calls registerPage at load).
import './site';
import './seo';
