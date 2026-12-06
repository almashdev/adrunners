import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { VizBoard, VizFaq } from '@almash/kit/seo-viz'
import '@almash/kit/seo-viz/viz.css'
import '@almash/kit/seo-viz/viz-standalone.css'
import { vizSections } from './viz'
import { boardForPath } from '@/lib/seo-grid/board'
import { siteData } from '@/server/site'
import { btn, Page } from '@/features/site/Page'
import type { GridPage as GridData } from '@/lib/seo-grid/engine'

// One page of the SEO grid (REQ-071). Every sentence comes from the dimension tables and the place data; see src/lib/seo-grid.
export async function GridView({ page, tag = 'Ads and delivery' }: { page: GridData; tag?: string }) {
  const site = await siteData().catch(() => null)
  const board = boardForPath(page.path, site)
  return (
    <Page tag={tag} title={page.h1} lead={page.lead} trail={page.trail} path={page.path} nodes={[page.faqs.length >= 3 ? faq(page.faqs) : null]}>
      <p className="mb-10"><Link href={page.cta.href} className={btn}>{page.cta.label}</Link></p>
      <VizBoard sections={[...vizSections(page), ...(board?.sections ?? [])]} />
      <VizFaq items={page.faqs} />
      {page.credit && <p className="mt-10 text-xs text-mid">{page.credit}</p>}
      {board && board.sources.length > 0 && <p className="mt-2 text-xs text-mid">Sources: {board.sources.map((s) => `${s.name}${s.licence ? ` (${s.licence})` : ''}`).join('; ')}.</p>}
    </Page>
  )
}

/** A hub: a heading, an intro and groups of links. */
export function HubView({ h1, intro, trail, groups, path }: { h1: string; intro: string; trail: Array<[string, string?]>; groups: Array<{ title: string; links: Array<{ href: string; label: string }> }>; path: string }) {
  return <GridView page={{ path, canonical: path, title: h1, description: intro, h1, lead: intro, trail, sections: [], faqs: [], links: groups, cta: { label: 'Get an estimate', href: '/request' }, facts: 0, credit: null }} />
}
