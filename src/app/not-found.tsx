import Image from 'next/image'
import Link from 'next/link'
import { HangerArt, tradeOf } from '@/features/site/HangerArt'
import { Arrow, btn, btnOnDark, wrap } from '@/features/site/Parts'

// Any address that matches no page. Plain on purpose: it needs no data, so it always renders.
export const metadata = { title: 'Page not found | AdRunners', robots: { index: false, follow: true } }

export default function NotFound() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-black text-white">
      <div className="hero__grid" aria-hidden="true" />
      <div className={`${wrap} relative py-6`}><Link href="/" className="inline-flex min-h-[44px] items-center"><span className="sr-only">AdRunners home</span><Image src="/logo-white.svg" alt="" width={204} height={32} className="h-8 w-auto" /></Link></div>
      <div className={`${wrap} relative grid items-center gap-10 py-10 sm:grid-cols-[minmax(0,1fr)_240px] lg:py-20`}>
        <div>
          <p className="section-tag !text-white/65">404</p>
          <h1 className="mt-3 text-balance font-display text-4xl font-extrabold tracking-tight sm:text-6xl">That page is not here</h1>
          <p className="mt-4 max-w-lg text-lg text-white/70">The address may have changed. These pages will get you going again.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className={btn} href="/">AdRunners home<Arrow /></Link>
            <Link className={btnOnDark} href="/areas">Areas and open slots</Link>
            <Link className={btnOnDark} href="/pricing">Pricing</Link>
            <Link className={btnOnDark} href="/contact">Contact us</Link>
          </div>
        </div>
        <div className="hidden rotate-6 sm:block" aria-hidden="true"><HangerArt trade={tradeOf('plumbing')} className="h-auto w-full drop-shadow-2xl" /></div>
      </div>
    </main>
  )
}
