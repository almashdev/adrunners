import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { meta } from '@/lib/page-meta';
import { resolve, type Resolved } from './engine.ts';
import { ADRUNNERS } from './defs.ts';
import { retiredTarget } from './retired.ts';

/** Shared by the route trees: every page is offered to search (almash REQ-134); another way of writing an address moves to the page; an unknown one answers 404. */
export const resolveFor = (root: string, parts: string[]): Resolved | null => resolve(ADRUNNERS, `/${root}/${parts.join('/')}`);
export const pageFor = (root: string, parts: string[]): Resolved => {
  const r = resolveFor(root, parts), to = r ? r.moved : retiredTarget(`/${root}/${parts.join('/')}`, (p) => resolve(ADRUNNERS, p) !== null);
  if (to) permanentRedirect(to);
  return r ?? notFound();
};
export const metaFor = async (root: string, parts: string[]): Promise<Metadata> => {
  const r = resolveFor(root, parts);
  return r ? meta({ title: r.page.title, path: r.page.canonical, description: r.page.description }) : { title: 'Page not found', robots: { index: false, follow: false } };
};
