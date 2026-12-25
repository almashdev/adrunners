import Link from 'next/link'
import { runDate } from '@/features/request/run-date'
import { nextRun, requestHref } from '@/features/request/quick'
import { siteData } from '@/server/site'
import { TradeIcon, IconTile } from './icons'
import { AREAS_HEADER, AREAS_MORE, AREAS_NOTE } from './home-copy'
import { Arrow, btnGhost, DateTile, Section, SectionHead, SlotMeter } from './Parts'

// The next open run of every area, from the database: the date, the slots left, the industries already taken.
export async function Areas() {
  const site = await siteData()
  const trade = new Map(site.industries.map((i) => [i.id, i.name]))
  return (
    <Section id="areas" tone="cream">
      <SectionHead tag={AREAS_HEADER.tag} title={AREAS_HEADER.title} lead={AREAS_HEADER.lead}><Link href="/areas" className={btnGhost}>See every date<Arrow /></Link></SectionHead>
      <ul className="mt-8 grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] lg:grid-cols-3" data-testid="live-runs">
        {site.areas.map((a, n) => {
          const run = nextRun(a)
          return (
            <li key={a.slug} className="rv lift @container relative flex flex-col rounded-2xl border border-black/10 bg-white p-4 sm:p-5" style={{ ['--i' as string]: n % 3 }}>
              <div className="flex items-start gap-4 @max-[14rem]:flex-wrap @max-[14rem]:justify-between">
                {run ? <DateTile iso={run.run_date} /> : <IconTile name="calendar" />}
                <div className="min-w-0 flex-1 @max-[14rem]:order-last @max-[14rem]:basis-full">
                  <h3 className="font-display text-xl font-extrabold text-black"><Link href={`/areas/${a.slug}`} className="underline-offset-4 hover:underline">{a.name}</Link></h3>
                  <p className="text-sm text-mid">{run ? runDate(run.run_date) : 'Next date to be set'}</p>
                </div>
                {run && <p className="text-right text-sm font-semibold leading-tight text-black"><span className="font-display text-2xl font-extrabold">{run.open_slots}</span><br />of {run.capacity} open</p>}
              </div>
              {run && <div className="mt-4"><SlotMeter open={run.open_slots} capacity={run.capacity} /></div>}
              <p className="mt-2 flex sm:mt-3 sm:min-h-[1.75rem] flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mid">
                {!run ? 'Ask and we tell you first.' : run.taken.length ? <><span>Taken:</span>{run.taken.slice(0, 3).map((t) => <span key={t} className="inline-flex items-center gap-1 text-black/75"><TradeIcon id={t} className="h-4 w-4" />{trade.get(t) ?? t}</span>)}{run.taken.length > 3 && <span>and {run.taken.length - 3} more</span>}</> : 'Every industry is still open.'}
              </p>
              <Link href={requestHref({ area: a.slug, run: run?.id })} className="group mt-1 inline-flex min-h-[44px] items-center gap-2 font-semibold text-brand-dark sm:mt-3"><span className="underline underline-offset-4">Request a slot<span className="sr-only"> in {a.name}</span></span><Arrow /></Link>
            </li>
          )
        })}
        <li className="rv flex flex-col justify-between rounded-2xl border border-dashed border-black/25 p-5" style={{ ['--i' as string]: site.areas.length % 3 }}>
          <div className="flex items-start gap-4"><IconTile name={AREAS_MORE.icon} /><div className="min-w-0"><h3 className="font-display text-xl font-extrabold text-black">{AREAS_MORE.name}</h3><p className="text-sm text-mid">{AREAS_MORE.sub}</p></div></div>
          <p className="mt-4 text-sm text-mid">{AREAS_NOTE}</p>
          <Link href="/contact" className="group mt-3 inline-flex min-h-[44px] items-center gap-2 font-semibold text-brand-dark"><span className="underline underline-offset-4">Ask about your area</span><Arrow /></Link>
        </li>
      </ul>
    </Section>
  )
}
