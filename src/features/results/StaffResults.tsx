import { Panel, when } from '@/features/staff/ui'
import { torontoDay, type Results } from './model'
import { door, type DoorStaff } from '@/server/staff'
import { StaffResultsBody } from './StaffResultsBody'

/** The QR code, the campaign page and the results of one slot booking, on the staff booking page (#results). */
export async function StaffBookingResults({ staff, id }: { staff: DoorStaff & { role: string }; id: string }) {
  const r = await door<Results | null>(staff, 'staff_read', 'booking_results', { id }).catch(() => null)
  if (!r || r.status === 'cancelled') return null
  return (
    <div id="results" className="mt-5 scroll-mt-24" data-testid="staff-results">
      <Panel title="QR code, campaign page and results">
        <StaffResultsBody id={id} first={r} today={torontoDay()} canEdit={staff.role !== 'finance'} />
        {(r.log?.length ?? 0) > 0 && <details className="mt-4 text-sm"><summary className="inline-flex min-h-[44px] cursor-pointer items-center font-semibold text-brand-dark">Address changes ({r.log!.length})</summary>
          <ul className="divide-y divide-border">{r.log!.map((l, i) => <li key={i} className="break-words py-2 text-black">{when(l.at)}, {l.by}: {l.from ?? 'no address'} to {l.to ?? 'no address'}</li>)}</ul></details>}
      </Panel>
    </div>
  )
}
