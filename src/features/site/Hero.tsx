import { CountUp } from './Motion'
import { DoorScene } from './DoorScene'
import { HeroStreet } from './HeroStreet'
import { QuickStart } from './QuickStart'
import { Arrow, wrap } from './Parts'
import { HERO_BADGE, HERO_CTA_SECOND, HERO_LEAD, HERO_STATS, HERO_TITLE } from './home-copy'

// The home hero: what we sell (a door hanger on a front door), who it is for, and the first two questions of a request
// with a date and a price. The words are there at once; only transform moves on arrival, so nothing holds the page back.
export function Hero() {
  return (
    <section className="hero relative overflow-hidden bg-black pt-16 text-white">
      <div className="hero__grid" aria-hidden="true" />
      <div className={`${wrap} relative grid gap-x-12 gap-y-8 pb-8 pt-6 sm:pt-10 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-center lg:pt-12`}>
        <div className="flex min-w-0 flex-col">
          <p className="inline-flex w-fit items-center gap-2.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-sm font-semibold"><span className="hero__dot" aria-hidden="true" />{HERO_BADGE}</p>
          <h1 className="mt-4 text-balance font-display text-[2.15rem] font-extrabold leading-[1.06] tracking-tight sm:text-5xl xl:text-[3.75rem]">{HERO_TITLE.before}<span className="text-brand">{HERO_TITLE.accent}</span>{HERO_TITLE.after}</h1>
          <p className="order-3 mt-5 max-w-xl text-pretty text-base leading-relaxed text-white/75 sm:order-none sm:text-lg">{HERO_LEAD}</p>
          <div className="mt-5 max-w-xl sm:mt-6"><QuickStart /></div>
          <a href="#how-it-works" className="group order-4 mt-3 inline-flex min-h-[44px] w-fit items-center gap-2 font-semibold text-white/85 underline-offset-4 hover:underline">{HERO_CTA_SECOND}<Arrow /></a>
        </div>
        <DoorScene />
      </div>
      <div className={`${wrap} relative`}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/12 py-6 lg:grid-cols-4">
          {HERO_STATS.map((s) => { const m = /^(\d+)(K\+)$/.exec(s.display); return (
            <div key={s.label} className="flex flex-col-reverse"><dt className="mt-0.5 text-sm font-medium text-white/65">{s.label}</dt><dd className="font-display text-[1.75rem] font-extrabold leading-tight tracking-tight sm:text-3xl">{m ? <CountUp to={Number(m[1])} suffix={m[2]} /> : s.display}</dd></div>) })}
        </dl>
      </div>
      <HeroStreet />
    </section>
  )
}
