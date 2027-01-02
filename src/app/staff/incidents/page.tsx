import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Badge, Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Row { id: string; created_at: string; kind: string; body: string; status: 'open' | 'resolved'; resolution: string | null; run_date: string | null; booking_id: string | null; number: string | null; reporter: string | null; by_advertiser: boolean; answer: string | null }
const KIND: Record<string, string> = { missed_doors: 'Missed doors', complaint: 'Complaint', damaged: 'Damaged', safety: 'Safety', other: 'Other' }
export const dynamic = 'force-dynamic'

// Problems on a run or a slot: any staff member records one, Operations and Admin settle it with a note.
export default async function Incidents() {
  const staff = await requireStaff('/staff/incidents')
  const d = await door<{ open: number; rows: Row[] }>(staff, 'staff_read', 'incidents')
  const canResolve = staff.role === 'admin' || staff.role === 'ops'
  const canAdd = staff.role !== 'finance'
  return (
    <>
      <Live topics={['runs']} />
      <Title sub={d.open ? `${d.open} open. Operations and Admin settle each one with a note.` : 'Nothing is open. Record anything that went wrong on a run.'}>Incidents</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Newest first">
          {d.rows.length === 0 ? <Empty>No incidents recorded.</Empty> : (
            <Table head={['When', 'What', 'Request', 'Said', 'State']} label="Incidents" list={{ filters: ['What'] }}>
              {d.rows.map((i) => (
                <tr key={i.id} id={`i-${i.id}`} data-testid="incident-row" className="scroll-mt-28 border-t border-border target:bg-amber-50">
                  <td className={td}>{when(i.created_at)}<span className="block text-xs text-mid">{i.reporter}</span></td>
                  <td className={td}>{KIND[i.kind] ?? i.kind}</td>
                  <td className={td}>{i.booking_id ? <Link className="underline" href={`/staff/bookings/${i.booking_id}`}>{i.number}</Link> : ''}</td>
                  <td className={td}>{i.body}{i.resolution ? <span className="block text-xs text-mid">Settled: {i.resolution}</span> : null}{i.answer ? <span className="block text-xs text-mid">The advertiser read: {i.answer}</span> : null}</td>
                  <td className={td}>{i.status === 'resolved' ? <Badge status="done" /> : canResolve ? (
                    <Act action="incident_resolve" hidden={{ id: i.id }} label="Settle" className="space-y-1"><label className="sr-only" htmlFor={`res-${i.id}`}>How it was settled</label><input id={`res-${i.id}`} name="resolution" maxLength={2000} placeholder={i.by_advertiser ? 'Note for the team' : 'How it was settled'} className={sinput} />
                      {i.by_advertiser ? <><label className="block text-xs font-semibold text-mid" htmlFor={`ans-${i.id}`}>What the advertiser reads</label><textarea id={`ans-${i.id}`} name="answer" required minLength={3} maxLength={1000} rows={3} className={`${sinput} py-2`} /></> : null}</Act>) : <Badge status="new" />}</td>
                </tr>))}
            </Table>)}
        </Panel>
        {canAdd ? (
          <Panel title="Record an incident">
            <Act action="incident_add" label="Record" className="space-y-3">
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="kind">What kind</label>
                <select id="kind" name="kind" className={sinput} defaultValue="other">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="number">Request number (optional)</label><input id="number" name="number" maxLength={20} className={sinput} /></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="body">What happened</label><textarea id="body" name="body" rows={4} maxLength={4000} className={sinput} /></div>
            </Act>
          </Panel>) : null}
      </div>
    </>
  )
}
