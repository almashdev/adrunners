import Link from 'next/link'
import { HangerArt, TRADES } from './HangerArt'
import { FINAL_CTA as F } from './home-copy'
import { Arrow, btn, btnOnDark, wrap } from './Parts'

/** The closing call: the pieces of one run, side by side, one of each trade. */
export function FinalCTA({ calculator = '/#calculator' }: { calculator?: string }) {
  return (
    <section className="relative overflow-hidden bg-black text-white" data-noabar="">
      <div className="hero__grid" aria-hidden="true" />
      <div className={`${wrap} relative grid items-center gap-10 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:py-0`}>
        <div className="lg:py-20">
          <p className="section-tag !text-white/65">{F.tag}</p>
          <h2 className="mt-3 text-balance font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{F.title}</h2>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/70">{F.lead}</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/request" className={btn}>{F.primary}<Arrow /></Link><Link href={calculator} className={btnOnDark}>{F.second}</Link></div>
        </div>
        <div className="fan -mb-32 h-[270px] lg:mb-0 lg:h-[400px]" aria-hidden="true">{TRADES.map((t, i) => <div key={t.id} className="fan__card" style={{ ['--k' as string]: i - 2 }}><HangerArt trade={{ ...t, id: `fan-${t.id}` }} className="block h-auto w-full drop-shadow-2xl" /></div>)}</div>
      </div>
    </section>
  )
}
