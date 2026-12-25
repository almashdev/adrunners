import { calcDistPrice, rateCard } from '@/lib/pricing'
import { siteData } from '@/server/site'
import { BreakEven } from './BreakEven'
import { COMPARE as C } from './home-copy'
import { Section, SectionHead } from './Parts'

export async function CompareWays() {
  const site = await siteData()
  const card = rateCard(site), area = site.areas[0]
  const per = area ? calcDistPrice(card, 1000, [area.name], Object.keys(card.freq_mult)[0] ?? '') : null
  return (
    <Section id="compare" tone="cream">
      <SectionHead tag={C.tag} title={C.title} lead={C.lead} />
      <div className="rv mt-8 overflow-hidden rounded-2xl border border-black/10 bg-white">
        <table className="ways w-full text-left text-[0.9375rem]">
          <caption className="sr-only">{C.title}</caption>
          <thead><tr>{C.head.map((h, i) => <th key={i} scope="col" className={`p-4 font-display font-bold ${i === 1 ? 'bg-black text-white' : 'text-black'}`}>{h || <span className="sr-only">Question</span>}</th>)}</tr></thead>
          <tbody>{C.rows.map((r, n) => <tr key={r[0]} className="border-t border-black/10">{r.map((x, i) => (i === 0 ? <th key={i} scope="row" className="p-4 font-semibold text-mid">{x}</th> : <td key={i} data-label={C.head[i]} className={`p-4 ${i === 1 ? 'bg-black font-semibold text-white' : 'text-black/80'}`}>{x}{i === 1 && n === 0 && per !== null && <span className="mt-1 block text-sm font-medium text-brand">Delivery in {area!.name}: ${per} per 1,000 doors</span>}</td>))}</tr>)}</tbody>
        </table>
      </div>
      <BreakEven />
    </Section>
  )
}
