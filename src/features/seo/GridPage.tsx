import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { VizBoard, VizFaq } from '@almash/kit/seo-viz'
import '@almash/kit/seo-viz/viz.css'
import '@almash/kit/seo-viz/viz-standalone.css'
import { vizLinks, vizSections } from './viz'
import { withRunLinks } from '@/lib/seo-grid/area-links'
import { boardForPath } from '@/lib/seo-grid/board'
import { ADRUNNERS } from '@/lib/seo-grid/defs'
import { placeBySlug } from '@/lib/seo-grid/places'
import { calcDistPrice, rateCard } from '@/lib/pricing'
import type { SiteData } from '@/lib/site-types'
import { siteData } from '@/server/site'
import { nextRun, requestHref } from '@/features/request/quick'
import { Page } from '@/features/site/Page'
import { Arrow, btn, btnGhost, DateTile, h2 } from '@/features/site/Parts'
import { PlaceLeadForm } from '@/features/site/PlaceLeadForm'
import type { GridPage as GridData } from '@/lib/seo-grid/engine'

/** The live part of a search page: the next open runs from the database, the page's own area first. */
function RunsCard({ site, own }: { site: SiteData; own?: string }) {
  const areas = [...site.areas].filter((a) => nextRun(a)).sort((a, b) => Number(b.name === own) - Number(a.name === own) || nextRun(a)!.run_date.localeCompare(nextRun(b)!.run_date)).slice(0, 3)
  if (!areas.length) return null
  const card = rateCard(site), once = Object.keys(card.freq_mult)[0] ?? ''
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-5" data-testid="grid-runs">
      <p className="font-display text-lg font-bold text-black">{own && areas[0]!.name === own ? `Next run in ${own}` : 'Next open runs'}</p>
      <ul className="mt-3 space-y-3">{areas.map((a) => { const r = nextRun(a)!; return (
        <li key={a.slug}><Link href={requestHref({ area: a.slug, run: r.id })} prefetch={false} className="group flex items-center gap-3"><DateTile iso={r.run_date} /><span className="min-w-0 flex-1"><span className="block font-semibold text-black underline-offset-4 group-hover:underline">{a.name}</span><span className="block text-sm text-mid">{r.open_slots} of {r.capacity} slots open, ${calcDistPrice(card, 1000, [a.name], once)} per 1,000 doors</span></span><Arrow /></Link></li>) })}</ul>
    </div>
  )
}

// One page of the SEO grid (REQ-071). Every sentence comes from the dimension tables and the place data; see src/lib/seo-grid.
export async function GridView({ page: base, tag = 'Ads and delivery' }: { page: GridData; tag?: string }) {
  const site = await siteData().catch(() => null)
  const page = withRunLinks(base, site?.areas ?? [])
  const board = boardForPath(page.path, site)
  const m = /\/in\/([^/]+)$/.exec(page.path), place = m ? placeBySlug(m[1]!) : null
  const own = place && site?.areas.some((a) => a.name === place.name) ? place.name : undefined
  const ask = place && !own && place.country === 'CA' && place.feature === 'city' ? place : null
  return (
    <Page tag={tag} title={page.h1} lead={page.lead} trail={place && page.trail.at(-1)?.[0] !== place.name ? [...page.trail.slice(0, -1), [page.trail.at(-1)![0], page.path.slice(0, m!.index) || undefined], [place.name]] : page.trail} path={page.path} nodes={[page.faqs.length >= 3 ? faq(page.faqs) : null]}
      side={site ? <RunsCard site={site} own={own} /> : undefined}
      actions={<><Link href={page.cta.href} className={btn}>{page.cta.label}<Arrow /></Link>{ask && <a href="#ask" className={btnGhost}>Ask for a run in {ask.name}</a>}</>}>
      <div className="grid-board">
        <VizBoard sections={[...vizSections(page), ...(board?.sections ?? [])]} />
        {ask && (
          <section id="ask" aria-labelledby="ask-h" className="my-10 grid scroll-mt-20 gap-6 rounded-3xl bg-cream p-5 sm:p-8 lg:grid-cols-2 lg:gap-12" data-noabar="">
            <div><h2 id="ask-h" className={h2}>Want a run in {ask.name}?</h2><p className="mt-3 leading-relaxed text-mid">{ADRUNNERS.serve(ask).served ? `We deliver across the region, but ${ask.name} has no shared run on the calendar yet.` : `We do not deliver in ${ask.name} yet.`} Leave your email and we write to you when a run opens. Nothing is booked and there is nothing to pay.</p><p className="mt-3 text-mid">Ready now? <Link href="/areas" className="font-semibold text-brand-dark underline underline-offset-4">See the areas with open runs</Link></p></div>
            <PlaceLeadForm place={ask.name} service={page.h1.slice(0, 80)} />
          </section>)}
        <VizBoard sections={vizLinks(page)} idPrefix="more" />
        <VizFaq items={page.faqs} />
      </div>
      {page.credit && <p className="mt-10 text-xs text-mid">{page.credit}</p>}
      {board && board.sources.length > 0 && <p className="mt-2 text-xs text-mid">Sources: {board.sources.map((s) => `${s.name}${s.licence ? ` (${s.licence})` : ''}`).join('; ')}.</p>}
    </Page>
  )
}

/** A hub: a heading, an intro and groups of links. */
export function HubView({ h1, intro, trail, groups, path }: { h1: string; intro: string; trail: Array<[string, string?]>; groups: Array<{ title: string; links: Array<{ href: string; label: string }> }>; path: string }) {
  return <GridView page={{ path, canonical: path, title: h1, description: intro, h1, lead: intro, trail, sections: [], faqs: [], links: groups, cta: { label: 'Get an estimate', href: '/request' }, facts: 0, credit: null }} />
}
