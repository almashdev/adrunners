import 'server-only';
import { sharedRead } from '@almash/kit/db';
import { rpc } from './db';

// One programmatic page is one database read (app.seo_page). Null means 404; a redirect means the term is a synonym.
// The address is a municipality of the kit's place set (@almash/kit/places, seeded into app.place) or a delivery area.
export interface SeoFact { key: string; label: string; value: string }
export interface SeoPage {
  redirect?: string;
  term: { slug: string; name: string; noun: string; slot_type: string | null; synonyms: string[] };
  area: { slug: string; page_slug?: string; area_slug?: string | null; /** the delivery area is one part of the place (Etobicoke in Toronto), so the page never claims the whole city */ part?: boolean; name: string; intro: string | null; updated_at: string };
  /** false for a municipality AdRunners does not deliver to yet: a page for people, never indexed, with no figures. */
  served: boolean;
  /** the municipality of the kit's place set this page is for; null for a delivery area that is not one */
  place: { slug: string; name: string; official_name: string; kind: string; region: string; has_facts: boolean; population: number | null; facts_source: string | null } | null;
  facts: SeoFact[]; run: { id: string; run_date: string; open_slots: number; capacity: number } | null;
  price_per_1000_cents: number | null; data_source: string | null; score: { facts: number; needed: number; has_run: boolean }; indexable: boolean;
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
