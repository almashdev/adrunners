import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { btn, Page } from '@/features/site/Page'
import { FAQ } from '@/lib/faq'
import { FAQ_PAGE as F } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'

const PATH = '/faq'
export const metadata = meta({ title: 'Door Hanger Advertising FAQ', path: PATH,
  description: 'Answers about AdRunners door hanger and flyer campaigns: industry exclusivity, booking a slot, pricing, artwork, areas and how fast we reply.' })

export default function FaqPage() {
  return (
    <Page tag={F.tag} title={F.title} trail={[['Home', '/'], ['FAQ']]} path={PATH} nodes={[faq(FAQ)]}>
      <dl className="divide-y divide-border">
        {FAQ.map((f) => (
          <div key={f.question} className="py-5">
            <dt className="font-display text-lg font-bold text-black">{f.question}</dt>
            <dd className="mt-2 max-w-3xl leading-relaxed text-mid">{f.answer}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex flex-wrap gap-4">
        <Link href="/request" className={btn}>{F.cta}</Link>
        <Link href="/pricing" className="inline-flex min-h-[48px] items-center font-semibold text-brand-dark underline underline-offset-4">{F.ctaSecond}</Link>
      </div>
    </Page>
  )
}
