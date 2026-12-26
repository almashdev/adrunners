import type { Metadata } from 'next';
import { pageMeta, type MetaInput } from '@almash/kit/seo';
import { seo } from './seo';

/** Page metadata through the kit: canonical on our own origin, Open Graph and Twitter tags, noindex without a canonical. The brand is added to a title only where it fits. */
export function meta(o: MetaInput): Metadata {
  const m = pageMeta(seo, { ...o, rawTitle: o.rawTitle ?? o.title.length + seo.titleSuffix!.length > 60, image: o.image ?? `/og?title=${encodeURIComponent(o.title.replace(/ \| AdRunners$/, ''))}` });
  return { title: m.title, description: m.description, alternates: m.alternates ? { canonical: m.alternates.canonical } : undefined, robots: m.robots, openGraph: m.openGraph, twitter: m.twitter } as Metadata;
}
