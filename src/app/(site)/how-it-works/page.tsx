import Link from 'next/link'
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
      <section className="bg-white py-16" aria-labelledby="book-online">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 id="book-online" className="font-display text-2xl font-extrabold tracking-tight text-black sm:text-3xl">Book, pay and approve online</h2>
          <ol className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[['Get your quote', 'Send a slot request. We email one clear quote: the price, the HST and the date to pay by.'],
              ['Sign and pay', 'Sign the advertising terms with your name and pay by card on one page. Your slot is booked on the run right away.'],
              ['Send your artwork', 'Upload a PDF or a print-size image from your account. We tell you the exact size if a file is too small.'],
              ['Approve your proof', 'Check the proof we send and approve it, or ask for changes. Nothing is printed until you approve it.']].map(([t, d], i) => (
              <li key={t} className="rounded-2xl border border-border bg-cream p-6"><p className="text-sm font-semibold text-brand-dark">Step {i + 1}</p><h3 className="mt-1 font-display text-lg font-bold text-black">{t}</h3><p className="mt-2 text-sm text-mid">{d}</p></li>))}
          </ol>
          <p className="mt-6 text-sm text-mid">Booking several months? <Link href="/bundles" className="font-semibold text-brand-dark underline underline-offset-2">Bundles save on every slot</Link>. Questions about paying or refunds? Read the <Link href="/faq" className="font-semibold text-brand-dark underline underline-offset-2">answers to common questions</Link> or the <Link href="/terms#advertising" className="font-semibold text-brand-dark underline underline-offset-2">advertising terms</Link>.</p>
        </div>
      </section>
      <WhyAdRunners />
      <WebSupport />
      <FinalCTA />
      <Footer />
    </main>
  )
}
