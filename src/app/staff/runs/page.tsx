import Link from 'next/link'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { Act } from '@/features/staff/Act'
import { sbtn2, sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { addMonths, FILL_WORD, fillOf, filterRuns, monthName, monthsFrom, openProofs, RUN_FILTERS, type Fill, type Plan, type PlanRun } from '@/features/staff/runs-view'
import { day, Empty, FillBar, Title } from '@/features/staff/ui'
import { StaffWaitlist } from '@/features/waitlist/StaffWaitlist'
import { door, requireStaff } from '@/server/staff'

const TONE: Record<Fill, string> = { empty: 'border-border bg-white', filling: 'border-brand bg-brand-light', full: 'border-emerald-700 bg-emerald-50', printing: 'border-amber-600 bg-amber-50', out: 'border-amber-600 bg-amber-50', done: 'border-border bg-neutral-100', skipped: 'border-dashed border-mid bg-white' }
const lbl = 'mb-1 block text-xs font-semibold text-mid'
const pill = (on: boolean) => `inline-flex min-h-[40px] items-center rounded-full border px-4 text-sm font-semibold ${on ? 'border-black bg-black text-white' : 'border-border bg-white text-black hover:border-mid'}`

function RunCard({ r, area = false }: { r: PlanRun; area?: boolean }) {
  const f = fillOf(r), open = openProofs(r)
  return (
    <Link href={`/staff/runs/${r.id}`} data-testid="run-row" className={`block min-h-[44px] rounded-lg border p-2.5 text-left hover:border-black ${TONE[f]}`}>
      <span className={`flex items-baseline gap-2 ${area ? 'justify-between' : 'flex-col gap-y-0'}`}><span className="whitespace-nowrap text-sm font-bold text-black">{area ? `${r.area}, ` : ''}{day(r.run_date).replace(/, \d{4}$/, '')}</span>{f !== 'empty' && f !== 'filling' && <span className="text-xs font-semibold text-black">{FILL_WORD[f]}</span>}</span>
      {f !== 'skipped' && <span className="mt-1.5 block"><FillBar booked={r.booked} capacity={r.capacity} /></span>}
      {(r.asked > 0 || open > 0 || r.print?.late) && <span className="mt-1 block text-xs font-semibold text-black">{[r.print?.late ? 'Prints late' : '', open > 0 ? `${open} ${open === 1 ? 'proof' : 'proofs'} to finish` : '', r.asked > 0 ? `${r.asked} asked` : ''].filter(Boolean).join(', ')}</span>}
    </Link>
  )
}

export default async function Runs({ searchParams }: { searchParams: Promise<{ view?: string; from?: string; area?: string; show?: string }> }) {
  const staff = await requireStaff('/staff/runs')
  const q = await searchParams
  const from = /^20\d{2}-(0[1-9]|1[0-2])$/.test(q.from ?? '') ? q.from! : undefined
  // late runs are read over every month, so they stand in a list, not in the calendar of six months
  const late = q.show === 'late', plan = await door<Plan>(staff, 'staff_read', 'runs_plan', late ? { show: 'late' } : from ? { from } : {})
  const list = late || q.view === 'list', canRun = staff.role === 'admin' || staff.role === 'ops'
  const area = plan.areas.some((a) => a.id === q.area) ? q.area : undefined, show = RUN_FILTERS.some(([k]) => k && k === q.show) ? q.show : undefined
  const runs = filterRuns(plan.runs, { area, show }), months = monthsFrom(plan.from), areas = plan.areas.filter((a) => (area ? a.id === area : true) && (!area && !show ? true : runs.some((r) => r.area_id === a.id)))
  const href = (o: { view?: string; from?: string; area?: string; show?: string }) => {
    const n = new URLSearchParams()
    for (const [k, v] of Object.entries({ view: list ? 'list' : undefined, from, area, show, ...o })) if (v) n.set(k, v)
    return `/staff/runs${n.size ? `?${n}` : ''}`
  }
  return (
    <>
      <Live topics={['runs', 'bookings']} />
      <Title sub="One shared run per area per month, one business per industry on each run.">Runs</Title>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav aria-label="Views" className="flex gap-2"><Link href={href({ view: undefined, ...(late ? { show: undefined } : {}) })} aria-current={!list ? 'page' : undefined} className={pill(!list)}>Calendar</Link><Link href={href({ view: 'list' })} aria-current={list ? 'page' : undefined} className={pill(list)}>List</Link></nav>
        {!late && <nav aria-label="Months" className="flex items-center gap-1 sm:ml-auto"><Link href={href({ from: addMonths(plan.from, -6) })} aria-label="Six months back" className={`${sbtn2} w-11 px-0`}><ChevronLeft aria-hidden className="size-5" /></Link><span className="px-1 text-sm font-semibold text-black">{monthName(months[0]!).replace(/ \d{4}$/, '')} to {monthName(months[5]!)}</span><Link href={href({ from: addMonths(plan.from, 6) })} aria-label="Six months ahead" className={`${sbtn2} w-11 px-0`}><ChevronRight aria-hidden className="size-5" /></Link></nav>}
      </div>
      <form className="mb-4 grid grid-cols-2 items-end gap-3 sm:flex" action="/staff/runs">
        {list && <input type="hidden" name="view" value="list" />}{from && <input type="hidden" name="from" value={from} />}
        <div><label className={lbl} htmlFor="f_area">Area</label><select id="f_area" name="area" defaultValue={area ?? ''} className={sinput}><option value="">All areas</option>{plan.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div><label className={lbl} htmlFor="f_show">Show</label><select id="f_show" name="show" defaultValue={show ?? ''} className={sinput}>{RUN_FILTERS.map(([k, w]) => <option key={k} value={k}>{w}</option>)}</select></div>
        <button className={`${sbtn2} max-sm:col-span-2`}>Filter</button>
      </form>
      {canRun && (
        <details className="mb-5 rounded-xl border border-border bg-white">
          <summary className="flex min-h-[48px] cursor-pointer items-center gap-2 px-4 text-sm font-semibold text-black"><CalendarPlus aria-hidden className="size-4" />Add a run</summary>
          <Act action="run_add" label="Add the run" className="grid gap-3 border-t border-border p-4 sm:grid-cols-3">
            <div><label className={lbl} htmlFor="r_area">Area</label><select id="r_area" name="area_id" required defaultValue={area ?? ''} className={sinput}><option value="" disabled>Pick the area</option>{plan.areas.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div><label className={lbl} htmlFor="r_date">Run date</label><input id="r_date" name="run_date" type="date" required className={sinput} /></div>
            <div><label className={lbl} htmlFor="r_cap">Slots (empty uses the usual number)</label><input id="r_cap" name="capacity" type="number" min={1} max={500} className={sinput} /></div>
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-black sm:col-span-3"><input type="checkbox" name="anyway" value="true" className="size-5" />Add it even when the area has a run that month</label>
          </Act>
        </details>)}
      <StaffWaitlist staff={staff} />
      {runs.length === 0 ? <Empty>{area || show ? <>No run matches. <Link href={href({ area: undefined, show: undefined })} className="font-semibold text-brand-dark underline underline-offset-2">Show all runs</Link></> : 'No runs in these months. The coming months are planned each night, or add one above.'}</Empty> : list ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{runs.map((r) => <li key={r.id}><RunCard r={r} area /></li>)}</ul>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-white xl:block" role="region" aria-label="Run calendar" tabIndex={0}>
            <table className="w-full table-fixed" data-testid="run-calendar"><thead className="border-b border-border bg-cream"><tr><th scope="col" className="w-32 px-3 py-2 text-left text-xs font-semibold text-mid">Area</th>{months.map((m) => <th key={m} scope="col" className="px-2 py-2 text-left text-xs font-semibold text-mid">{monthName(m)}</th>)}</tr></thead>
              <tbody className="divide-y divide-border">{areas.map((a) => <tr key={a.id}><th scope="row" className="px-3 py-2 text-left align-top text-sm font-bold text-black">{a.name}</th>{months.map((m) => <td key={m} className="p-1.5 align-top"><div className="space-y-1.5">{runs.filter((r) => r.area_id === a.id && r.run_date.startsWith(m)).map((r) => <RunCard key={r.id} r={r} />)}</div></td>)}</tr>)}</tbody></table>
          </div>
          <div className="space-y-6 xl:hidden">{months.map((m) => { const mine = runs.filter((r) => r.run_date.startsWith(m)); return mine.length ? <section key={m} aria-labelledby={`m-${m}`}><h2 id={`m-${m}`} className="mb-2 font-display text-lg font-bold text-black">{monthName(m)}</h2><ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{mine.map((r) => <li key={r.id}><RunCard r={r} area /></li>)}</ul></section> : null })}</div>
        </>)}
    </>
  )
}
