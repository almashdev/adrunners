import Link from 'next/link'
import { Footer } from '@/features/site/Footer'
import { Navbar } from '@/features/site/Navbar'

export default function NotFound() {
  return (
    <main>
      <Navbar />
      <section className="bg-cream pt-36 pb-24">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <span className="section-tag">404</span>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-black">That page is not here</h1>
          <p className="mt-4 text-mid">The address may have changed. These pages will get you going again.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 font-semibold text-brand-dark">
            <Link className="underline underline-offset-4" href="/">AdRunners home</Link>
            <Link className="underline underline-offset-4" href="/areas">Areas and open slots</Link>
            <Link className="underline underline-offset-4" href="/pricing">Pricing</Link>
            <Link className="underline underline-offset-4" href="/contact">Contact us</Link>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  )
}
