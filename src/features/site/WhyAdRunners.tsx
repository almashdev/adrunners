import { IconTile } from './icons'
import { WHY_FEATURES, WHY_HEADER } from './home-copy'
import { Section, SectionHead } from './Parts'
import { SlotBoard } from './SlotBoard'

export function WhyAdRunners() {
  return (
    <Section id="why-adrunners" tone="black">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-14">
        <div>
          <SectionHead tag={WHY_HEADER.tag} title={WHY_HEADER.title} dark />
          <ul className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
            {WHY_FEATURES.map((f, i) => <li key={f.title} className="rv flex gap-4" style={{ ['--i' as string]: i }}><IconTile name={f.icon} dark /><div className="min-w-0"><h3 className="font-display text-[1.0625rem] font-bold text-white">{f.title}</h3><p className="mt-1 text-[0.9375rem] leading-relaxed text-white/70">{f.body}</p></div></li>)}
          </ul>
        </div>
        <SlotBoard />
      </div>
    </Section>
  )
}
