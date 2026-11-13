import { FinalCTA } from '@/features/site/FinalCTA'
import { Footer } from '@/features/site/Footer'
import { HowItWorks } from '@/features/site/HowItWorks'
import { PageJsonLd } from '@/features/site/JsonLd'
import { Navbar } from '@/features/site/Navbar'
import { WebSupport } from '@/features/site/WebSupport'
import { WhyAdRunners } from '@/features/site/WhyAdRunners'
import { meta } from '@/lib/page-meta'

const PATH = '/how-it-works'
export const metadata = meta({ title: 'How AdRunners Campaigns Work', path: PATH,
  description: 'How an AdRunners campaign runs, step by step: choose your campaign, we print your door hangers, we deliver them door to door, you get more leads.' })

export default function HowItWorksPage() {
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['How it works']]} path={PATH} />
      <section className="bg-cream pt-28 pb-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="section-tag">How it works</span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-5xl">From your idea to the front door</h1>
          <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />
        </div>
      </section>
      <HowItWorks />
      <WhyAdRunners />
      <WebSupport />
      <FinalCTA />
      <Footer />
    </main>
  )
}
