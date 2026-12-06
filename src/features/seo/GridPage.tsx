import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { VizBoard, VizFaq } from '@almash/kit/seo-viz'
import { btn, Page } from '@/features/site/Page'
import { vizSections } from './viz'
import type { GridPage as GridData } from '@/lib/seo-grid/engine'

// One page of the SEO grid (REQ-071). Every sentence comes from the dimension tables and the place data; see src/lib/seo-grid.
export function GridView({ page, tag = 'Ads and delivery' }: { page: GridData; tag?: string }) {
  return (
    <Page tag={tag} title={page.h1} lead={page.lead} trail={page.trail} path={page.path} nodes={[page.faqs.length >= 3 ? faq(page.faqs) : null]}>
      <p className="mb-10"><Link href={page.cta.href} className={btn}>{page.cta.label}</Link></p>
      <VizBoard sections={vizSections(page)} />
      <VizFaq items={page.faqs} />
      {page.credit && <p className="mt-10 text-xs text-mid">{page.credit}</p>}
    </Page>
  )
}

/** A hub: a heading, an intro and groups of links. */
export function HubView({ h1, intro, trail, groups, path }: { h1: string; intro: string; trail: Array<[string, string?]>; groups: Array<{ title: string; links: Array<{ href: string; label: string }> }>; path: string }) {
  return <GridView page={{ path, canonical: path, title: h1, description: intro, h1, lead: intro, trail, sections: [], faqs: [], links: groups, cta: { label: 'Get an estimate', href: '/request' }, facts: 0, credit: null }} />
}
