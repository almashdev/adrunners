import type { PageDoc } from '@/features/mobile/blocks';

// Split from index.ts so an area file can import registerPage without a cycle (index.ts imports the area files).
// REQ-094: the page builders. Each area adds its own file under pages/ and one import line below, then calls registerPage.
// A pattern is a site path with [param] and [...rest] segments, the same as src/app folders. The most specific pattern wins.
export interface PageCtx { path: string; params: Record<string, string>; origin: string; signedIn: boolean }
export type PageBuilder = (ctx: PageCtx) => Promise<PageDoc | null> | PageDoc | null;

export const builders: Array<{ pattern: string; build: PageBuilder }> = [];
export function registerPage(pattern: string, build: PageBuilder): void {
  const i = builders.findIndex((b) => b.pattern === pattern);
  if (i >= 0) builders[i] = { pattern, build }; else builders.push({ pattern, build });
}


/** Match a path against a pattern; returns the params or null. */
export function matchPattern(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/').filter(Boolean), got = path.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const params: Record<string, string> = {};
  let i = 0;
  for (const w of want) {
    const rest = /^\[\.\.\.(\w+)\]$/.exec(w), one = /^\[(\w+)\]$/.exec(w);
    if (rest) { if (i >= got.length) return null; params[rest[1]!] = got.slice(i).join('/'); i = got.length; }
    else if (one) { if (i >= got.length) return null; params[one[1]!] = got[i++]!; }
    else if (got[i] === w) i++;
    else return null;
  }
  return i === got.length ? params : null;
}
