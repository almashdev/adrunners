import Link from 'next/link'
import { btn, Page } from '@/features/site/Page'
import { ABOUT } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'

const PATH = '/about'
export const metadata = meta({ title: 'About AdRunners, Door to Door Advertising', path: PATH,
  description: 'AdRunners prints door hangers and flyers and delivers them door to door across the Greater Toronto Area, one business per industry on each shared run.' })

const h2 = 'mt-10 font-display text-2xl font-bold text-black'
const p = 'mt-3 max-w-3xl leading-relaxed text-mid'
export default function AboutPage() {
  return (
    <Page tag="About" title={ABOUT.title} trail={[['Home', '/'], ['About']]} path={PATH} lead={ABOUT.lead}>
      {ABOUT.sections.map((sec) => (
        <div key={sec.h}>
          <h2 className={h2}>{sec.h}</h2>
          <p className={p}>{sec.p.map((x, i) => (typeof x === 'string' ? x : <Link key={i} href={x.href} className="underline">{x.text}</Link>))}</p>
        </div>
      ))}
      <div className="mt-10"><Link href="/request" className={btn}>{ABOUT.cta}</Link></div>
    </Page>
  )
}
