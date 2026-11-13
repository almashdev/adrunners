import 'server-only';
import { sharedRead } from '@almash/kit/db';
import { rpc } from './db';

// One programmatic page is one database read (app.seo_page). Null means 404; a redirect means the term is a synonym.
export interface SeoFact { key: string; label: string; value: string }
export interface SeoPage {
  redirect?: string;
  term: { slug: string; name: string; noun: string; slot_type: string | null; synonyms: string[] };
  area: { slug: string; name: string; intro: string; updated_at: string };
  facts: SeoFact[]; run: { id: string; run_date: string; open_slots: number; capacity: number } | null;
  price_per_1000_cents: number; data_source: string | null; score: { facts: number; needed: number; has_run: boolean }; indexable: boolean;
  siblings: Array<{ slug: string; name: string }>; nearby: Array<{ slug: string; name: string }>;
}
const SLUG = /^[a-z][a-z0-9-]{1,59}$/;
export async function seoPage(service: string, place: string): Promise<SeoPage | null> {
  if (!SLUG.test(service) || !SLUG.test(place)) return null;
  return rpc<SeoPage | null>('seo_page', { p_family: 'AR1', p_term: service, p_place: place });
}
/** The pages that pass the quality gate: the only ones a sitemap lists and an indexed page links to. Shared for five minutes. */
export const seoIndexable = (): Promise<Array<{ path: string; lastmod: string }>> =>
  sharedRead('seo_indexable', () => rpc<Array<{ path: string; lastmod: string }> | null>('seo_indexable_json').then((r) => r ?? []));
