import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { meta } from '@/lib/page-meta';
import { resolve, type Resolved } from './engine.ts';
import { ADRUNNERS } from './defs.ts';
import { retiredTarget } from './retired.ts';

/** Shared by the route trees: an unknown or invalid address answers 404; a page outside the core scope is served noindex, follow. */
export const resolveFor = (root: string, parts: string[]): Resolved | null => resolve(ADRUNNERS, `/${root}/${parts.join('/')}`);
export const pageFor = (root: string, parts: string[]): Resolved => {
  const r = resolveFor(root, parts);
  if (r) return r;
  const to = retiredTarget(`/${root}/${parts.join('/')}`, (p) => resolve(ADRUNNERS, p) !== null);
  if (to) permanentRedirect(to);
  return notFound();
};
export const metaFor = (root: string, parts: string[]): Metadata => {
  const r = resolveFor(root, parts);
  return r ? meta({ title: r.page.title, path: r.page.canonical, description: r.page.description, noindex: !r.index }) : { title: 'Page not found', robots: { index: false, follow: false } };
};
