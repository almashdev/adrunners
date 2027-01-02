import { PhoneNumber } from '@/features/staff/PhoneNumber'
import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { day, Panel, when } from '@/features/staff/ui'
import { door, type DoorStaff } from '@/server/staff'

export interface WaitRow { id: string; run_id: string; run_date: string; area: string; industry: string; business_name: string | null; name: string; email: string; phone: string | null; status: 'waiting' | 'offered' | 'claimed' | 'missed'; hold_until: string | null; booking_id: string | null; number: string | null; created_at: string }
const word = (w: WaitRow) => (w.status === 'waiting' ? 'Waiting' : w.status === 'offered' ? `Held until ${when(w.hold_until)}` : w.status === 'missed' ? 'Did not answer in time' : 'Took the place')

const stillWaits = (w: WaitRow) => w.status === 'waiting' || w.status === 'offered'

/** Who waits for a place, by run, first in line on top. Nothing shows when nobody waits. */
export async function StaffWaitlist({ staff }: { staff: DoorStaff & { role: string } }) {
  const rows = await door<WaitRow[]>(staff, 'staff_read', 'waitlist').catch(() => [])
  if (!rows.length) return null
  const runs = [...new Map(rows.map((r) => [r.run_id, r])).values()]
  return (
    <div className="mb-5" id="waitlist" data-testid="staff-waitlist"><Panel title={`Waitlist (${rows.filter(stillWaits).length})`}>
      {runs.map((run) => <details key={run.run_id} open={runs.length === 1} className="border-t border-border first-of-type:border-0"><summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-black">{run.area}, {day(run.run_date)}: {rows.filter((r) => r.run_id === run.run_id && stillWaits(r)).length}</summary>
        <ol className="divide-y divide-border pb-2">{rows.filter((r) => r.run_id === run.run_id).map((w) => (
          <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"><div className="min-w-0"><p className="font-semibold text-black">{w.business_name ?? w.name} <span className="font-normal text-mid">{w.industry}</span></p>
            <p className="break-words text-mid">{w.name}, <a className="underline" href={`mailto:${w.email}`}>{w.email}</a>{w.phone ? <>, <PhoneNumber phone={w.phone} kind="waitlist" id={w.id} /></> : ''}</p></div>
            <div className="flex items-center gap-3"><span className="text-mid">{w.booking_id ? <Link className="font-semibold text-brand-dark underline underline-offset-2" href={`/staff/bookings/${w.booking_id}`}>{w.number}</Link> : word(w)}</span>
              {staff.role !== 'finance' && stillWaits(w) && <Act action="waitlist_remove" hidden={{ id: w.id }} label="Remove" quiet />}</div></li>))}</ol></details>)}
    </Panel></div>
  )
}
