import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { Page } from '@/features/site/Page'
import { Arrow, btn, btnGhost, Questions } from '@/features/site/Parts'
import { FAQ } from '@/lib/faq'
import { FAQ_PAGE as F } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'

const PATH = '/faq'
export const metadata = meta({ title: 'Door Hanger Advertising FAQ', path: PATH,
  description: 'Answers about AdRunners door hanger and flyer campaigns: industry exclusivity, booking a slot, pricing, artwork, areas and how fast we reply.' })

export default function FaqPage() {
  return (
    <Page tag={F.tag} title={F.title} trail={[['Home', '/'], ['FAQ']]} path={PATH} nodes={[faq(FAQ)]}
      actions={<><Link href="/request" className={btn}>{F.cta}<Arrow /></Link><Link href="/pricing" className={btnGhost}>{F.ctaSecond}</Link></>}>
      <Questions columns items={FAQ} />
      <p className="mt-8 text-mid">Not answered here? <Link href="/contact" className="font-semibold text-brand-dark underline underline-offset-2">Ask us</Link> and a person replies.</p>
    </Page>
  )
}
