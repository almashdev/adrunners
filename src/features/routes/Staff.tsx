import { PlaceInput } from '@/features/forms/AddressFill'
import { dueWords, STAFF_WORD, type StaffRoute } from './model'

// its own string: a class exported by a 'use client' file (Act.tsx) does not reach a server page as text
export const sinput = 'min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-base text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'
const TONE: Record<string, string> = { unassigned: 'bg-amber-100 text-amber-900', finished: 'bg-amber-100 text-amber-900', approved: 'bg-emerald-100 text-emerald-900', cancelled: 'bg-neutral-200 text-neutral-700' }
export const RouteState = ({ r }: { r: Pick<StaffRoute, 'status' | 'late'> }) => (
  <span className="flex gap-1.5">{r.late && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-900">Late</span>}
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[r.status] ?? 'bg-brand-light text-brand-deep'}`}>{STAFF_WORD[r.status] ?? r.status}</span></span>)
export const dueStaff = (r: Pick<StaffRoute, 'due_from' | 'due_to'>) => dueWords(r.due_from, r.due_to)

export interface Person { id: string; name: string; has_email: boolean }
export const people = (list: Person[]) => list.map((d) => <option key={d.id} value={d.id} disabled={!d.has_email}>{d.name}{d.has_email ? '' : ' (add an email first)'}</option>)
const lab = 'text-xs font-semibold uppercase tracking-wide text-mid'
interface Values { name: string; hood: string; instructions: string | null; streets: string | null; doors_planned: number; due_from: string; due_to: string }
/** The fields of a route. With runs it is a new one (run and distributor too); with a value it is an edit. */
export function RouteFields({ runs, run, today, distributors, v }: { runs?: Array<{ id: string; label: string }>; run?: string; today?: string; distributors?: Person[]; v?: Values }) {
  const k = v ? 'e' : 'n', wide = v ? undefined : 'sm:col-span-2'
  return (
    <>
      <div className={`grid gap-3 ${v ? '' : 'sm:grid-cols-2'}`}>
        {runs && <div className={wide}><label className={lab} htmlFor={`${k}-run`}>Run</label><select id={`${k}-run`} name="run_id" required defaultValue={run || ''} className={`mt-1 ${sinput}`}><option value="" disabled>Pick the run</option>{runs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>}
        <div><label className={lab} htmlFor={`${k}-name`}>Route name</label><input id={`${k}-name`} name="name" required minLength={2} maxLength={80} defaultValue={v?.name} placeholder="North side" className={`mt-1 ${sinput}`} /></div>
        <div><label className={lab} htmlFor={`${k}-hood`}>Neighbourhood or postal area</label><PlaceInput hood id={`${k}-hood`} name="hood" required minLength={2} maxLength={80} defaultValue={v?.hood} placeholder="L5B, near the park" className={`mt-1 ${sinput}`} /></div>
        <div><label className={lab} htmlFor={`${k}-doors`}>Doors planned</label><input id={`${k}-doors`} name="doors_planned" type="number" inputMode="numeric" min={1} max={99999} required defaultValue={v?.doors_planned} className={`mt-1 ${sinput}`} /></div>
        <div className={`grid gap-3 ${v ? 'sm:grid-cols-2 lg:grid-cols-1' : 'grid-cols-2'}`}><div><label className={lab} htmlFor={`${k}-from`}>First day</label><input id={`${k}-from`} name="due_from" type="date" required defaultValue={v?.due_from ?? today} className={`mt-1 ${sinput}`} /></div>
          <div><label className={lab} htmlFor={`${k}-to`}>Last day</label><input id={`${k}-to`} name="due_to" type="date" required defaultValue={v?.due_to ?? today} className={`mt-1 ${sinput}`} /></div></div>
        <div className={wide}><label className={lab} htmlFor={`${k}-streets`}>Streets, one on each line</label><textarea id={`${k}-streets`} name="streets" rows={4} maxLength={4000} defaultValue={v?.streets ?? ''} className={`mt-1 py-2 ${sinput}`} /></div>
        <div className={wide}><label className={lab} htmlFor={`${k}-how`}>Instructions for the distributor</label><textarea id={`${k}-how`} name="instructions" rows={3} maxLength={2000} defaultValue={v?.instructions ?? ''} aria-describedby={`${k}-how-h`} className={`mt-1 py-2 ${sinput}`} />
          <p id={`${k}-how-h`} className="mt-1 text-xs text-mid">The distributor reads this. Leave out who the advertisers are and what they pay.</p></div>
        {distributors && <div className={wide}><label className={lab} htmlFor={`${k}-who`}>Offer it to (optional)</label><select id={`${k}-who`} name="distributor_id" defaultValue="" className={`mt-1 ${sinput}`}><option value="">Nobody yet</option>{people(distributors)}</select></div>}
      </div>
    </>
  )
}
/** A small link for the runs page: how many routes a run has is on the page behind it. */
export const RunRoutesLink = ({ run }: { run: string }) => <a href={`/staff/routes?run=${run}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-dark underline underline-offset-2">Routes of this run</a>
