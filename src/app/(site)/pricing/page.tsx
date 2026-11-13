import Link from 'next/link'
import { btn, card, h2, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { calcDistPrice, calcPrintPrice, rateCard } from '@/lib/pricing'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/pricing'
export const metadata = meta({ title: 'Door Hanger and Flyer Pricing', path: PATH,
  description: 'Current AdRunners prices for door hanger printing and door-to-door distribution in the GTA, by size, quantity and area, with the bundle discount.' })

const cents = (v: number) => `$${v.toFixed(3).replace(/0$/, '')}`
const pct = (m: number) => (m === 1 ? 'Base price' : m < 1 ? `${Math.round((1 - m) * 100)}% less` : `${Math.round((m - 1) * 100)}% more`)

// Every number on this page is read from the rate card, the same rows the calculator and the staff quote use.
export default async function PricingPage() {
  const site = await siteData()
  const c = rateCard(site)
  const sample = [1000, 2500, 5000, 10000].filter((q) => q >= c.qty_min && q <= c.qty_max)
  const size = Object.keys(c.print_base)[1] ?? Object.keys(c.print_base)[0] ?? ''
  return (
    <Page tag="Pricing" title="Door hanger and flyer pricing" trail={[['Home', '/'], ['Pricing']]} path={PATH}
      lead={`Printing is priced per piece, distribution per door. Book both together and the bundle discount takes ${Math.round(c.bundle_discount * 100)}% off.`}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className={card}>
          <h2 className={h2}>Printing, per piece</h2>
          <table className="mt-4 w-full text-left text-sm">
            <thead><tr className="text-mid"><th scope="col" className="py-2 font-semibold">Size (inches)</th><th scope="col" className="py-2 font-semibold">Full colour, one side</th></tr></thead>
            <tbody>{Object.entries(c.print_base).map(([k, v]) => <tr key={k} className="border-t border-border"><td className="py-2">{k}</td><td className="py-2">{cents(v)}</td></tr>)}</tbody>
          </table>
          <ul className="mt-4 space-y-1 text-sm text-mid">
            {Object.entries(c.sides_mult).filter(([, m]) => m !== 1).map(([k, m]) => <li key={k}>{k}: {pct(m)}</li>)}
            {Object.entries(c.color_mult).filter(([, m]) => m !== 1).map(([k, m]) => <li key={k}>{k}: {pct(m)}</li>)}
            {Object.entries(c.paper_add).filter(([, a]) => a > 0).map(([k, a]) => <li key={k}>{k}: add {cents(a)} per piece</li>)}
          </ul>
        </div>
        <div className={card}>
          <h2 className={h2}>Quantity breaks</h2>
          <table className="mt-4 w-full text-left text-sm">
            <thead><tr className="text-mid"><th scope="col" className="py-2 font-semibold">Pieces</th><th scope="col" className="py-2 font-semibold">Print price</th></tr></thead>
            <tbody>{c.qty_breaks.map(([q, m]) => <tr key={q} className="border-t border-border"><td className="py-2">{q.toLocaleString('en-CA')} or more</td><td className="py-2">{pct(m)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className={card}>
          <h2 className={h2}>Distribution, per door</h2>
          <table className="mt-4 w-full text-left text-sm">
            <thead><tr className="text-mid"><th scope="col" className="py-2 font-semibold">Area</th><th scope="col" className="py-2 font-semibold">Per door</th><th scope="col" className="py-2 font-semibold">Per 1,000 doors</th></tr></thead>
            <tbody>{site.areas.map((a) => <tr key={a.slug} className="border-t border-border"><td className="py-2"><Link className="underline underline-offset-2" href={`/areas/${a.slug}`}>{a.name}</Link></td><td className="py-2">{cents(c.dist_base * a.dist_mult)}</td><td className="py-2">${calcDistPrice(c, 1000, [a.name], Object.keys(c.freq_mult)[0] ?? '')}</td></tr>)}</tbody>
          </table>
        </div>
        <div className={card}>
          <h2 className={h2}>Sample bundles</h2>
          <p className="mt-2 text-sm text-mid">{size} full colour, double sided, printed and delivered once in {site.areas[0]?.name}, bundle discount included.</p>
          <table className="mt-4 w-full text-left text-sm">
            <thead><tr className="text-mid"><th scope="col" className="py-2 font-semibold">Pieces</th><th scope="col" className="py-2 font-semibold">Estimate</th></tr></thead>
            <tbody>{sample.map((q) => {
              const sub = calcPrintPrice(c, q, size, 'Full Colour', 'Double Sided', 'Standard') + calcDistPrice(c, q, site.areas[0] ? [site.areas[0].name] : [], 'One-Time')
              return <tr key={q} className="border-t border-border"><td className="py-2">{q.toLocaleString('en-CA')}</td><td className="py-2">${(sub - Math.round(sub * c.bundle_discount)).toLocaleString('en-CA')}</td></tr>
            })}</tbody>
          </table>
        </div>
      </div>
      <p className="mt-8 text-sm text-mid">{setting(site, 'estimate_note')}</p>
      <div className="mt-6 flex flex-wrap gap-4">
        <Link href="/#calculator" className={btn}>Open the price calculator</Link>
        <Link href="/request" className="inline-flex min-h-[48px] items-center font-semibold text-brand-dark underline underline-offset-4">Request a slot on a run</Link>
      </div>
    </Page>
  )
}
