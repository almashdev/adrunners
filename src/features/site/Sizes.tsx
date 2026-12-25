import { siteData } from '@/server/site'
import { rateCard } from '@/lib/pricing'
import { HangerArt, tradeOf } from './HangerArt'
import { SIZES as S } from './home-copy'
import { centsText } from './pages-copy'
import { Section, SectionHead, TextLink } from './Parts'

const inches = (key: string) => { const m = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(key); return m ? { w: Number(m[1]), h: Number(m[2]) } : null }
const LOOK = ['dental', 'plumbing', 'renovation', 'restaurant']
const inch = (n: number) => `calc(${n} * var(--inch))`

/** The sizes of the rate card to scale (one CSS length per inch), beside a bank card (85.6 x 54 mm). */
export function SizesToScale() {
  return siteData().then((site) => {
    const c = rateCard(site)
    const list = Object.entries(c.print_base).map(([key, base], i) => ({ key, base, in: inches(key), look: tradeOf(LOOK[i % LOOK.length]!) })).filter((s) => s.in)
    return (
      <div className="sizes flex flex-wrap items-end justify-center gap-x-3 gap-y-6 sm:gap-x-8" data-testid="sizes">
        {list.map((s) => (
          <figure key={s.key} className="flex flex-col items-center text-center">
            <div className="lift overflow-hidden rounded-[6px] shadow-xl shadow-black/20" style={{ width: inch(s.in!.w), height: inch(s.in!.h), background: s.look.b }}>
              {s.in!.w > 5 ? <div className="flex h-full flex-col justify-between p-[8%] text-left" style={{ background: `linear-gradient(160deg, ${s.look.a}, ${s.look.b})`, color: s.look.ink }}><span className="font-display text-[length:calc(1*var(--inch))] font-extrabold leading-none">{s.look.head[0]} {s.look.head[1]}</span><s.look.I className="h-2/5 w-auto self-end" strokeWidth={1.4} aria-hidden="true" /><span className="rounded-sm bg-white px-[6%] py-[4%] font-display text-[length:calc(0.6*var(--inch))] font-extrabold leading-none text-black">{s.look.offer}</span></div>
                : <HangerArt trade={s.look} className="block h-auto w-full" />}
            </div>
            <figcaption className="mt-3 text-[0.8125rem] font-bold leading-tight text-black sm:text-sm">{s.in!.w} x {s.in!.h}<span className="block font-medium text-mid">{centsText(s.base)}</span></figcaption>
          </figure>
        ))}
        <figure className="flex flex-col items-center text-center">
          <div className="flex flex-col justify-between rounded-[5px] bg-gradient-to-br from-[#4a4a4a] to-black p-[4px] shadow-lg" style={{ width: inch(3.37), height: inch(2.13) }}><i className="block h-[26%] w-[20%] rounded-[2px] bg-[#e6c36f]" /><i className="block h-[10%] w-[70%] rounded-full bg-white/40" /></div>
          <figcaption className="mt-3 text-[0.8125rem] font-medium leading-tight text-mid sm:text-sm">{S.card}<span className="block">to compare</span></figcaption>
        </figure>
      </div>
    )
  })
}

export function Sizes() {
  return (
    <Section id="sizes" tone="cream">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
        <div><SectionHead tag={S.tag} title={S.title} lead={S.lead} /><p className="mt-3 text-sm text-mid">Inches. Prices are {S.from}, full colour, before quantity breaks.</p><TextLink href="/pricing">{S.cta}</TextLink></div>
        <SizesToScale />
      </div>
    </Section>
  )
}
