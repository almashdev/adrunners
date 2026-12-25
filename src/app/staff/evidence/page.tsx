import Link from 'next/link'
import { ExportLink } from '@/features/staff/ExportLink'
import { NotForRole } from '@/features/staff/NotForRole'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Badge, Empty, Table, td, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Fee { id: string; number: string; booking_id: string; business: string | null; kind: string; amount_cents: number; evidence_state: string; override_reason: string | null; created_at: string;
  evidence: Array<{ kind: string; auto: boolean; note: string | null; at: string; by: string | null }> }
const KIND: Record<string, string> = { late_booking: 'Late-booking fee', cancellation: 'Kept on a cancellation' }
const EV: Record<string, string> = { terms: 'Signed terms', quote: 'Quote showing the fee', request: 'The change request', payment: 'Payment', proof: 'Approved proof', artwork: 'Artwork', note: 'Note' }
const STATE: Record<string, string> = { ok: 'approved', blocked: 'missing', override: 'cancelled' }

// Every fee with its evidence. The proof is gathered by itself; a fee without the signed terms and a quote or request waits for
// Finance, and an Admin may let it through with a reason.
export default async function Evidence() {
  const staff = await requireStaff('/staff/evidence')
  if (staff.role !== 'admin' && staff.role !== 'finance') return <NotForRole title="Fee evidence" who="Finance" />
  const { rows } = await door<{ rows: Fee[] }>(staff, 'staff_read', 'evidence')
  return (
    <>
      <Live topics={['todos']} />
      <Title sub="Each fee needs proof the advertiser agreed to it. The signed terms, the quote or request, the payment and the artwork are added by themselves. A fee with no proof waits here.">Fee evidence</Title>
      <p className="mb-4 text-sm"><Link href="/staff/disputes" className="font-semibold text-brand-dark underline underline-offset-2">Card disputes and the dispute kit</Link></p>
      {rows.length > 0 && <ExportLink kind="fees" role={staff.role} />}
      {rows.length === 0 ? <Empty>No fees yet. Late-booking fees and the part kept on a cancellation appear here, from the <Link href="/staff/bookings" className="font-semibold text-brand-dark underline underline-offset-2">slot requests</Link>.</Empty> : (
        <Table head={['Booking', 'Fee', 'Evidence', 'State', 'Add or decide']}>
          {rows.map((f) => (
            <tr key={f.id} data-testid="fee-row">
              <td className={td}><Link className="font-semibold underline" href={`/staff/bookings/${f.booking_id}`}>{f.number}</Link><span className="block text-xs text-mid">{f.business}</span><span className="block text-xs text-mid">{when(f.created_at)}</span></td>
              <td className={td}>{KIND[f.kind] ?? f.kind}<span className="block font-semibold">{dollarsCents(f.amount_cents)}</span></td>
              <td className={td}><ul className="space-y-0.5 text-xs">{f.evidence.map((e, i) => <li key={i}>{EV[e.kind] ?? e.kind}{e.note ? `: ${e.note}` : ''}{e.auto ? '' : e.by ? ` (${e.by})` : ''}</li>)}</ul></td>
              <td className={td}><Badge status={STATE[f.evidence_state] ?? f.evidence_state} /><span className="block text-xs text-mid">{f.evidence_state === 'blocked' ? 'Waiting for evidence' : f.evidence_state === 'override' ? `Let through: ${f.override_reason}` : 'Has evidence'}</span></td>
              <td className={td}>
                <div className="space-y-2">
                  <Act action="fee_evidence_act" hidden={{ what: 'check', id: f.id }} label="Check again" quiet />
                  <Act action="fee_evidence_act" hidden={{ what: 'note', id: f.id }} label="Add a note" quiet className="space-y-1"><input name="note" placeholder="What is the evidence" aria-label="Evidence note" maxLength={1000} className={sinput} /></Act>
                  {f.evidence_state === 'blocked' && staff.role === 'admin' && <Act action="fee_evidence_act" hidden={{ what: 'override', id: f.id }} label="Let it through" quiet className="space-y-1"><input name="note" placeholder="Reason" aria-label="Reason" maxLength={300} className={sinput} /></Act>}
                </div>
              </td>
            </tr>))}
        </Table>)}
    </>
  )
}
