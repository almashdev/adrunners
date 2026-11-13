import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { faq, service } from '@almash/kit/seo'
import { runDate } from '@/features/request/OpenRuns'
import { btn, card, h2, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { seo } from '@/lib/seo'
import { seoIndexable, seoPage, type SeoPage } from '@/server/seo-pages'

// "Service in area" pages (family AR1). Generated on demand from one database read, never pre-built. Every sentence
// with a number comes from that read; a fact that is missing drops its sentence. A page below the quality gate is
// served to people with noindex and no canonical, and is in no sitemap.
type Props = { params: Promise<{ service: string; place: string }> }
const path = (p: SeoPage) => `/distribution/${p.term.slug}/${p.area.slug}`
const fact = (p: SeoPage, key: string) => p.facts.find((f) => f.key === key)?.value
const description = (p: SeoPage) => {
  const run = p.run ? ` Next run ${runDate(p.run.run_date)}, ${p.run.open_slots} slots open.` : ''
  return `${p.term.name} in ${p.area.name} from ${fact(p, 'price_per_1000')} per 1,000 doors, one business per industry on each run.${run}`.slice(0, 160)
}

/** Questions answered with this page's own numbers only. */
function questions(p: SeoPage) {
  const out: Array<{ question: string; answer: string }> = []
  out.push({ question: `How much does ${p.term.name.toLowerCase()} cost in ${p.area.name}?`, answer: `Delivery in ${p.area.name} is ${fact(p, 'price_per_1000')} per 1,000 doors. Printing is priced per piece on top, and booking both together takes the bundle discount off.` })
  if (p.run) out.push({ question: `When is the next run in ${p.area.name}?`, answer: `The next run goes out on ${runDate(p.run.run_date)}. ${p.run.open_slots} of ${p.run.capacity} advertiser slots are open.` })
  if (fact(p, 'households')) out.push({ question: `How many households can I reach in ${p.area.name}?`, answer: `${p.area.name} has ${fact(p, 'households')} households${p.data_source ? ` (${p.data_source})` : ''}.` })
  if (fact(p, 'fsas')) out.push({ question: `Which postal areas does the ${p.area.name} run cover?`, answer: `The run covers these postal areas: ${fact(p, 'fsas')}.` })
  return out
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { service: s, place } = await params
  const p = await seoPage(s, place)
  if (!p || p.redirect) return { robots: { index: false, follow: true } }
  return meta({ title: `${p.term.name} in ${p.area.name}`, description: description(p), path: path(p), noindex: !p.indexable, modified: p.area.updated_at })
}

export default async function ServiceInAreaPage({ params }: Props) {
  const { service: s, place } = await params
  const p = await seoPage(s, place)
  if (!p) notFound()
  if (p.redirect) permanentRedirect(p.redirect)
  const qs = questions(p)
  // An indexed page links only to pages that also pass the gate.
  const gated = new Set(p.indexable ? (await seoIndexable()).map((x) => x.path) : [])
  const linkable = (href: string) => !p.indexable || gated.has(href)
  return (
    <Page tag={p.area.name} title={`${p.term.name} in ${p.area.name}`} path={path(p)}
      trail={[['Home', '/'], ['Distribution', '/distribution'], [p.term.name, `/distribution/${p.term.slug}`], [p.area.name]]}
      lead={p.area.intro}
      nodes={[service(seo, { name: `${p.term.name} in ${p.area.name}`, path: path(p), description: description(p), serviceType: p.term.name, areaServed: [p.area.name], fromPriceCents: p.price_per_1000_cents }),
        qs.filter((q) => /\d/.test(q.answer)).length >= 3 ? faq(qs) : null]}>
      <div className="grid gap-6 md:grid-cols-[1fr_320px]">
        <div>
          <h2 className={h2}>{p.area.name} at a glance</h2>
          <dl className="mt-4 divide-y divide-border" data-testid="seo-facts">
            {p.facts.map((f) => (<div key={f.key} className="flex justify-between gap-6 py-2.5"><dt className="text-sm font-semibold text-mid">{f.label}</dt><dd className="text-right text-sm font-medium text-black">{f.key === 'next_run' && p.run ? runDate(p.run.run_date) : f.value}</dd></div>))}
          </dl>
          {p.data_source && <p className="mt-2 text-xs text-mid">Household figures: {p.data_source}.</p>}
          <h2 className={`${h2} mt-10`}>How a {p.area.name} run works</h2>
          <p className="mt-3 leading-relaxed text-mid">
            Your {p.term.noun} go out on a shared run with other local businesses, one business per industry, so yours is the only offer of its kind at the door.
            {p.run ? ` The next ${p.area.name} run is ${runDate(p.run.run_date)} and ${p.run.open_slots} of ${p.run.capacity} slots are open.` : ` Ask us for the next ${p.area.name} date.`}
          </p>
          {p.term.synonyms.length > 0 && <p className="mt-3 text-sm text-mid">Also searched as: {p.term.synonyms.map((x) => x.replace(/-/g, ' ')).join(', ')}.</p>}
          <h2 className={`${h2} mt-10`}>Questions about {p.area.name}</h2>
          <dl className="mt-2 divide-y divide-border">
            {qs.map((q) => (<div key={q.question} className="py-4"><dt className="font-semibold text-black">{q.question}</dt><dd className="mt-1 text-mid">{q.answer}</dd></div>))}
          </dl>
        </div>
        <aside className={`${card} h-fit`}>
          <p className="font-display text-lg font-bold text-black">{p.run ? `Next run: ${runDate(p.run.run_date)}` : 'Ask for the next date'}</p>
          <p className="mt-1 text-sm text-mid">{fact(p, 'price_per_1000')} per 1,000 doors delivered.</p>
          <Link href={`/request?area=${p.area.slug}${p.run ? `&run=${p.run.id}` : ''}`} className={`${btn} mt-4 w-full`}>Request a slot in {p.area.name}</Link>
          <Link href="/#calculator" className="mt-3 inline-flex min-h-[44px] items-center text-sm font-semibold text-brand-dark underline underline-offset-4">Open the price calculator</Link>
        </aside>
      </div>
      <nav aria-label="Related pages" className="mt-12 grid gap-6 md:grid-cols-2">
        <div><h2 className="font-display text-lg font-bold text-black">More in {p.area.name}</h2>
          <ul className="mt-2 space-y-1 text-mid">
            <li><Link className="underline underline-offset-2" href={`/areas/${p.area.slug}`}>Door hanger campaigns in {p.area.name}</Link></li>
            {p.siblings.filter((x) => linkable(`/distribution/${x.slug}/${p.area.slug}`)).map((x) => <li key={x.slug}><Link className="underline underline-offset-2" href={`/distribution/${x.slug}/${p.area.slug}`}>{x.name} in {p.area.name}</Link></li>)}
          </ul></div>
        <div><h2 className="font-display text-lg font-bold text-black">{p.term.name} nearby</h2>
          <ul className="mt-2 space-y-1 text-mid">{p.nearby.filter((x) => linkable(`/distribution/${p.term.slug}/${x.slug}`)).slice(0, 6).map((x) => <li key={x.slug}><Link className="underline underline-offset-2" href={`/distribution/${p.term.slug}/${x.slug}`}>{p.term.name} in {x.name}</Link></li>)}</ul></div>
      </nav>
    </Page>
  )
}
