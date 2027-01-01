import Link from 'next/link'
import { Page } from '@/features/site/Page'
import { Arrow, btn, btnGhost, cardWhite, DataTable, h2 } from '@/features/site/Parts'
import { SizesToScale } from '@/features/site/Sizes'
import { KindTiles } from '@almash/kit/by-category/KindTiles'
import { KINDS_LEAD, KINDS_TITLE, KINDS_WORDS, requestKinds } from '@/features/request/pick'
import { requestHref } from '@/features/request/quick'
import { centsText as cents, PRICING as P, pctText as pct } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'
import { calcDistPrice, calcPrintPrice, rateCard } from '@/lib/pricing'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/pricing'
export const metadata = meta({ title: 'Flyer and Door Hanger Distribution Cost, GTA', path: PATH,
  description: 'What flyer and door hanger distribution costs in the GTA per door and per 1,000, with printing prices by size and quantity and the bundle discount.' })


// Every number on this page is read from the rate card, the same rows the calculator and the staff quote use.
export default async function PricingPage() {
  const site = await siteData()
  const c = rateCard(site)
  const sample = [1000, 2500, 5000, 10000].filter((q) => q >= c.qty_min && q <= c.qty_max)
  const size = Object.keys(c.print_base)[1] ?? Object.keys(c.print_base)[0] ?? ''
  const once = Object.keys(c.freq_mult)[0] ?? ''
  const extras: Array<[string, string]> = [
    ...Object.entries(c.sides_mult).filter(([, m]) => m !== 1).map(([k, m]): [string, string] => [k, pct(m)]),
    ...Object.entries(c.color_mult).filter(([, m]) => m !== 1).map(([k, m]): [string, string] => [k, pct(m)]),
    ...Object.entries(c.paper_add).filter(([, a]) => a > 0).map(([k, a]): [string, string] => [k, `add ${cents(a)} per piece`]),
  ]
  return (
    <Page tag={P.tag} title={P.title} trail={[['Home', '/'], ['Pricing']]} path={PATH}
      lead={`Printing is priced per piece, distribution per door. Book both together and the bundle discount takes ${Math.round(c.bundle_discount * 100)}% off.`}
      actions={<><Link href="/request" className={btn}>{P.ctaSecond}<Arrow /></Link><Link href="/#calculator" className={btnGhost}>{P.cta}</Link></>}>
      <div className="mb-10"><KindTiles kinds={requestKinds(site)} title={KINDS_TITLE} lead={KINDS_LEAD} words={KINDS_WORDS} /></div>
      <section className="rounded-3xl bg-black p-5 text-white sm:p-8 lg:p-10" aria-labelledby="pr-sample">
        <h2 id="pr-sample" className="font-display text-2xl font-extrabold tracking-tight sm:text-[1.75rem]">{P.bundlesTitle}</h2>
        <p className="mt-2 max-w-3xl text-white/70">{size} full colour, double sided, printed and delivered once in {site.areas[0]?.name}, bundle discount included.</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{sample.map((q) => {
          const sub = calcPrintPrice(c, q, size, 'Full Colour', 'Double Sided', 'Standard') + calcDistPrice(c, q, site.areas[0] ? [site.areas[0].name] : [], 'One-Time')
          const total = sub - Math.round(sub * c.bundle_discount)
          return (
            <li key={q}><Link href={requestHref({ area: site.areas[0]?.slug, qty: q })} className="lift group flex h-full items-end justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-5 hover:border-white/45 sm:block">
              <span className="block text-sm font-semibold text-white/75">{q.toLocaleString('en-CA')} doors</span>
              <span className="block font-display text-3xl font-extrabold sm:mt-2 sm:text-4xl">${total.toLocaleString('en-CA')}</span>
              <span className="hidden text-sm text-white/65 sm:mt-1 sm:block">{cents(total / q)} a door, all in</span>
            </Link></li>)
        })}</ul>
        <p className="mt-4 text-sm text-white/65">{setting(site, 'estimate_note')}</p>
      </section>
      <div className="mt-10 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
        <div>
          <h2 className={h2}>{P.printTitle}</h2>
          <div className="mt-3"><DataTable caption={P.printTitle} head={['Size (inches)', 'Full colour, one side']} rows={Object.entries(c.print_base).map(([k, v]) => [k, cents(v)])} /></div>
          <ul className="mt-4 flex flex-wrap gap-2">{extras.map(([k, v]) => <li key={k} className="rounded-xl bg-cream px-3 py-2 text-sm text-black/80"><b className="font-semibold text-black">{k}</b>: {v}</li>)}</ul>
        </div>
        <div className="rounded-3xl bg-cream px-3 py-8 sm:px-6"><SizesToScale /></div>
      </div>
      <div className="mt-10 grid items-start gap-5 md:grid-cols-2">
        <div className={cardWhite}>
          <h2 className={h2}>{P.distTitle}</h2>
          <div className="mt-3"><DataTable caption={P.distTitle} head={['Area', 'Per door', 'Per 1,000 doors']} rows={site.areas.map((a) => [<Link key={a.slug} className="underline underline-offset-4" href={`/areas/${a.slug}`}>{a.name}</Link>, cents(c.dist_base * a.dist_mult), `$${calcDistPrice(c, 1000, [a.name], once)}`])} /></div>
        </div>
        <div className={cardWhite}>
          <h2 className={h2}>{P.qtyTitle}</h2>
          <div className="mt-3"><DataTable caption={P.qtyTitle} head={['Pieces', 'Print price']} rows={c.qty_breaks.map(([q, m]) => [`${q.toLocaleString('en-CA')} or more`, pct(m)])} /></div>
          <p className="mt-4 text-[0.9375rem] text-mid">Several runs in one campaign cost less each. <Link href="/bundles" className="font-semibold text-brand-dark underline underline-offset-4">See bundles</Link></p>
        </div>
      </div>
    </Page>
  )
}
