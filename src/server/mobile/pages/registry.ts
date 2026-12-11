import { createRegistry } from '@almash/kit/native-app/view-registry';
import { buttons, hero, h2, type ViewDoc } from '@/features/mobile/view';

// REQ-094: the page registry, the kit's createRegistry. Area files import registerPage from './registry' (not from './index': index
// imports the area files). A route is a site path with :param and a trailing * for the rest, the most specific route wins.
export interface PageCtx { path: string; params: Record<string, string>; origin: string; signedIn: boolean }
export type PageBuilder = (ctx: PageCtx) => Promise<ViewDoc | null> | ViewDoc | null;

const MISSING = new WeakSet<ViewDoc>();
/** True for a page made by notFoundPage: the API answers it with HTTP 404 (the kit screen still draws it). */
export const isNotFound = (doc: ViewDoc): boolean => MISSING.has(doc);

/** The page for a path nothing answers: the app draws it like any page, with ways on. */
export function notFoundPage(path: string): ViewDoc {
  const doc: ViewDoc = { title: '', path, blocks: [hero('404', 'That page was not found', 'Check the address, or go back to the home page.'), h2('Where to next?'),
    ...buttons([{ label: 'Go to the home page', href: '/' }, { label: 'How it works', href: '/how-it-works', kind: 'quiet' }, { label: 'Contact us', href: '/contact', kind: 'quiet' }])] };
  MISSING.add(doc);
  return doc;
}

const views = createRegistry<PageCtx, 'public'>();
export const registerPage = (route: string, build: PageBuilder): void => views.view({ route, auth: 'public', get: async (c) => (await build(c)) ?? notFoundPage(c.path) });

/** The page for a path, or the 404 page when no builder knows it. */
export async function buildPage(path: string, origin: string, signedIn = false): Promise<ViewDoc> {
  let hit: ReturnType<typeof views.find> = null;
  try { hit = views.find(path); } catch { hit = null; } // a path piece that does not decode
  return hit ? hit.def.get({ path, params: hit.params, origin, signedIn }) : notFoundPage(path);
}
