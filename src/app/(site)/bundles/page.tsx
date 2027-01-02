import Link from 'next/link'
import { faq, service } from '@almash/kit/seo'
import { IconTile } from '@/features/site/icons'
import { Page } from '@/features/site/Page'
import { Arrow, btn, btnGhost, card, cardWhite, h2, Questions } from '@/features/site/Parts'
import { BUNDLES as B, bpText as pct, bundleCodes, bundleFacts, bundleLate, bundleNote, bundleQuestions, bundleRepeat } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'
import { seo } from '@/lib/seo'
import { siteData } from '@/server/site'

const PATH = '/bundles'
export const metadata = meta({ title: 'Bundles and Multi-Month Door Hanger Campaigns', path: PATH,
  description: 'Book several months, several areas, or flyers with door hangers in one campaign and save on every slot. How bundle savings, promo codes and late booking work.' })


// Bundles, multi-month campaigns, promo codes and late booking, from the live settings (an Admin changes a number
// and this page follows).
export default async function BundlesPage() {
  const site = await siteData()
  const f = bundleFacts(site.settings)
  const { tiers } = f
  const questions = bundleQuestions(f)
  return (
    <Page tag={B.tag} title={B.title} trail={[['Home', '/'], ['Pricing', '/pricing'], ['Bundles']]} path={PATH}
      lead={B.lead}
      actions={<><Link href="/request" className={btn}>{B.cta}<Arrow /></Link><Link href="/pricing" className={btnGhost}>{B.ctaSecond}</Link></>}
      nodes={[service(seo, { name: 'Multi-month door hanger campaigns', path: PATH, serviceType: 'Door hanger distribution', areaServed: site.areas.map((a) => a.name),
        description: 'Several months, areas or slot types in one campaign, with a saving on every slot.' }), faq(questions)]}>
      {tiers.length > 0 && <section aria-labelledby="save-h" className="grid gap-8 rounded-3xl bg-black p-5 text-white sm:p-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center lg:p-10">
        <div><h2 id="save-h" className="font-display text-2xl font-extrabold tracking-tight sm:text-[1.75rem]">{B.saveTitle}</h2><p className="mt-3 leading-relaxed text-white/70">{bundleNote(f.cap)}</p></div>
        <table className="w-full text-left" data-testid="bundle-tiers">
          <thead><tr className="text-sm text-white/65"><th scope="col" className="pb-2 font-semibold">{B.saveHead[0]}</th><th scope="col" className="pb-2 text-right font-semibold">{B.saveHead[1]}</th></tr></thead>
          <tbody>{tiers.map(([n, bp]) => <tr key={n} className="border-t border-white/15"><th scope="row" className="py-3 font-display text-lg font-bold">{n} or more</th><td className="py-3 text-right font-display text-2xl font-extrabold text-brand">{pct(bp)}</td></tr>)}</tbody>
        </table>
      </section>}
      <section aria-labelledby="how-h" className="mt-12">
        <h2 id="how-h" className={h2}>{B.waysTitle}</h2>
        <ul className="mt-5 grid gap-4 md:grid-cols-3">{B.ways.map(([h, t], i) => <li key={h} className={cardWhite}><IconTile name={['calendar', 'map', 'layers'][i]!} /><h3 className="mt-4 font-display text-lg font-bold text-black">{h.replace(/\.$/, '')}</h3><p className="mt-1.5 text-[0.9375rem] leading-relaxed text-mid">{t}</p></li>)}</ul>
      </section>
      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
        {f.repeat.length > 0 && <section className={card} aria-labelledby="repeat-h"><h2 id="repeat-h" className="font-display text-lg font-bold text-black">{B.repeatTitle}</h2><p className="mt-2 text-[0.9375rem] leading-relaxed text-mid">{bundleRepeat(f.repeat, f.cap)}</p></section>}
        <section className={card} aria-labelledby="codes-h"><h2 id="codes-h" className="font-display text-lg font-bold text-black">{B.codesTitle}</h2><p className="mt-2 text-[0.9375rem] leading-relaxed text-mid">{bundleCodes(f.cap)}</p></section>
        <section className={card} aria-labelledby="late-h"><h2 id="late-h" className="font-display text-lg font-bold text-black">{B.lateTitle}</h2><p className="mt-2 text-[0.9375rem] leading-relaxed text-mid">{bundleLate(f)}</p></section>
      </div>
      <h2 className={`${h2} mt-12`}>{B.questionsTitle}</h2>
      <div className="mt-5"><Questions columns items={questions} /></div>
    </Page>
  )
}
