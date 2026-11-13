import type { Metadata } from 'next';
import { pageMeta, type MetaInput } from '@almash/kit/seo';
import { seo } from './seo';

/** Page metadata through the kit: canonical on our own origin, Open Graph and Twitter tags, noindex without a canonical. */
export function meta(o: MetaInput): Metadata {
  const m = pageMeta(seo, { ...o, image: o.image ?? `/og?title=${encodeURIComponent(o.title.replace(/ \| AdRunners$/, ''))}` });
  return { title: m.title, description: m.description, alternates: m.alternates ? { canonical: m.alternates.canonical } : undefined, robots: m.robots, openGraph: m.openGraph, twitter: m.twitter } as Metadata;
}
