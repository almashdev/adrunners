import Link from 'next/link'
import { FinalCTA } from '@/features/site/FinalCTA'
import { Footer } from '@/features/site/Footer'
import { HowItWorks } from '@/features/site/HowItWorks'
import { PageJsonLd } from '@/features/site/JsonLd'
import { IconTile } from '@/features/site/icons'
import { Navbar } from '@/features/site/Navbar'
import { PageHeader } from '@/features/site/Page'
import { Arrow, btn, btnGhost, cardWhite, Section, SectionHead } from '@/features/site/Parts'
import { WebSupport } from '@/features/site/WebSupport'
import { WhyAdRunners } from '@/features/site/WhyAdRunners'
import { HOW_PAGE as H } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'

const PATH = '/how-it-works'
export const metadata = meta({ title: 'How AdRunners Campaigns Work', path: PATH,
  description: 'How an AdRunners campaign runs, step by step: choose your campaign, we print your door hangers, we deliver them door to door, you get more leads.' })

export default function HowItWorksPage() {
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['How it works']]} path={PATH} />
      <PageHeader tag={H.tag} title={H.title} trail={[['Home', '/'], ['How it works']]}><Link href="/request" className={btn}>Request a slot<Arrow /></Link><Link href="/pricing" className={btnGhost}>See prices</Link></PageHeader>
      <HowItWorks tag={false} />
      <Section id="book-online" tone="cream" tight>
        <SectionHead title={H.onlineTitle} />
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {H.online.map(([t, d], i) => (
            <li key={t} className={`rv ${cardWhite}`} style={{ ['--i' as string]: i }}><IconTile name={['mail', 'pen', 'upload', 'check'][i]!} /><h3 className="mt-4 font-display text-lg font-bold text-black">{t}</h3><p className="mt-1.5 text-[0.9375rem] leading-relaxed text-mid">{d}</p></li>))}
        </ol>
        <p className="mt-6 text-mid">{H.note.map((x, i) => (typeof x === 'string' ? x : <Link key={i} href={x.href} className="font-semibold text-brand-dark underline underline-offset-2">{x.text}</Link>))}</p>
      </Section>
      <WhyAdRunners />
      <WebSupport />
      <FinalCTA />
      <Footer />
    </main>
  )
}
