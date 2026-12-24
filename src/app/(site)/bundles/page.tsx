import Link from 'next/link'
import { faq, service } from '@almash/kit/seo'
import { btn, card, h2, Page } from '@/features/site/Page'
import { BUNDLES as B, bpText as pct, bundleCodes, bundleFacts, bundleLate, bundleQuestions, bundleRepeat } from '@/features/site/pages-copy'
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
      nodes={[service(seo, { name: 'Multi-month door hanger campaigns', path: PATH, serviceType: 'Door hanger distribution', areaServed: site.areas.map((a) => a.name),
        description: 'Several months, areas or slot types in one campaign, with a saving on every slot.' }), faq(questions)]}>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card} aria-labelledby="save-h">
          <h2 id="save-h" className={`${h2} text-xl`}>{B.saveTitle}</h2>
          <table className="mt-4 w-full text-left text-sm" data-testid="bundle-tiers">
            <thead><tr className="border-b border-border text-mid"><th scope="col" className="py-2 font-semibold">{B.saveHead[0]}</th><th scope="col" className="py-2 font-semibold">{B.saveHead[1]}</th></tr></thead>
            <tbody>{tiers.map(([n, bp]) => <tr key={n} className="border-b border-border last:border-0"><td className="py-2 text-black">{n} or more</td><td className="py-2 font-semibold text-black">{pct(bp)}</td></tr>)}</tbody>
          </table>
          <p className="mt-3 text-sm text-mid">{B.saveNote}</p>
        </section>
        <section className={card} aria-labelledby="how-h">
          <h2 id="how-h" className={`${h2} text-xl`}>{B.waysTitle}</h2>
          <ul className="mt-4 space-y-3 text-sm text-black">
            {B.ways.map(([h, t]) => <li key={h}><strong>{h}</strong> {t}</li>)}
          </ul>
        </section>
        {f.repeat.length > 0 && <section className={card} aria-labelledby="repeat-h">
          <h2 id="repeat-h" className={`${h2} text-xl`}>{B.repeatTitle}</h2>
          <p className="mt-3 text-sm text-black">{bundleRepeat(f.repeat)}</p>
        </section>}
        <section className={card} aria-labelledby="codes-h">
          <h2 id="codes-h" className={`${h2} text-xl`}>{B.codesTitle}</h2>
          <p className="mt-3 text-sm text-black">{bundleCodes(f.cap)}</p>
        </section>
        <section className={card} aria-labelledby="late-h">
          <h2 id="late-h" className={`${h2} text-xl`}>{B.lateTitle}</h2>
          <p className="mt-3 text-sm text-black">{bundleLate(f)}</p>
        </section>
      </div>
      <h2 className={`${h2} mt-12`}>{B.questionsTitle}</h2>
      <dl className="mt-4 max-w-3xl divide-y divide-border">{questions.map((q) => <div key={q.question} className="py-4"><dt className="font-semibold text-black">{q.question}</dt><dd className="mt-1 text-sm text-mid">{q.answer}</dd></div>)}</dl>
      <div className="mt-10 flex flex-wrap gap-4">
        <Link href="/request" className={btn}>{B.cta}</Link>
        <Link href="/pricing" className="inline-flex min-h-[48px] items-center font-semibold text-brand-dark underline underline-offset-2">{B.ctaSecond}</Link>
      </div>
    </Page>
  )
}
