import Link from 'next/link'
import { IconTile } from '@/features/site/icons'
import { Page } from '@/features/site/Page'
import { Arrow, btn, cardWhite } from '@/features/site/Parts'
import { ABOUT } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'

const PATH = '/about'
export const metadata = meta({ title: 'About AdRunners, Door to Door Advertising', path: PATH,
  description: 'AdRunners prints door hangers and flyers and delivers them door to door across the Greater Toronto Area, one business per industry on each shared run.' })

const ICONS = ['print', 'shield', 'calculator', 'map', 'building']
export default function AboutPage() {
  return (
    <Page tag="About" title={ABOUT.title} trail={[['Home', '/'], ['About']]} path={PATH} lead={ABOUT.lead} actions={<Link href="/request" className={btn}>{ABOUT.cta}<Arrow /></Link>}>
      <div className="grid gap-4 md:grid-cols-6">
        {ABOUT.sections.map((sec, i) => (
          <section key={sec.h} className={`rv ${i === 0 ? 'rounded-2xl bg-black p-6 text-white md:col-span-4 lg:p-8' : `${cardWhite} md:col-span-2`}`}>
            <IconTile name={ICONS[i]!} dark={i === 0} />
            <h2 className={`mt-4 font-display font-bold ${i === 0 ? 'text-2xl' : 'text-xl text-black'}`}>{sec.h}</h2>
            <p className={`mt-2 leading-relaxed ${i === 0 ? 'max-w-2xl text-lg text-white/75' : 'text-mid'}`}>{sec.p.map((x, n) => (typeof x === 'string' ? x : <Link key={n} href={x.href} className="font-medium text-brand-dark underline underline-offset-2">{x.text}</Link>))}</p>
          </section>
        ))}
      </div>
    </Page>
  )
}
