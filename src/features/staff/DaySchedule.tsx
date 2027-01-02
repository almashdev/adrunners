import Link from 'next/link'
import { daySections, type DayPlan } from './desk-view'
import { STAFF_WORD } from '../routes/model'
import { Badge, day, Empty } from './ui'

/** What starts and ends today and tomorrow, with the distributor on each route (0203). Operations and Admins. */
export function DaySchedule({ days }: { days: DayPlan[] }) {
  return (
    <section aria-labelledby="desk-days"><h2 id="desk-days" className="mb-3 font-display text-lg font-bold text-black">Today and tomorrow</h2>
      <div className="grid gap-3 md:grid-cols-2" data-testid="desk-days">{days.map((d, i) => { const parts = daySections(d); return (
        <div key={d.day} className="rounded-xl border border-border bg-white p-4"><h3 className="font-semibold text-black">{i === 0 ? 'Today' : 'Tomorrow'}, {day(d.day)}</h3>
          {parts.length === 0 ? <div className="mt-2"><Empty>Nothing starts or ends.</Empty></div> : parts.map((p) => (
            <div key={p.title} className="mt-3"><h4 className="text-xs font-semibold uppercase tracking-wide text-mid">{p.title}</h4>
              <ul className="today-rows">{p.items.map((x) => (
                <li key={x.id} className="today-row"><div className="today-row__main"><Link href={x.url} className="today-row__open">{x.title}</Link><span className="text-sm text-mid">{x.line}</span>
                  <span className={`block text-sm font-semibold ${x.who ? 'text-black' : 'text-red-700'}`}>{x.who ?? 'No distributor yet'}</span></div><span className="shrink-0"><Badge status={x.status} word={STAFF_WORD[x.status]} /></span></li>))}</ul></div>))}
        </div>) })}</div>
    </section>
  )
}
