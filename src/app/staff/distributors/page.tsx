import Link from 'next/link'
import { NotForRole } from '@/features/staff/NotForRole'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { PAYOUT_METHOD } from '@/features/partners/model'
import { Badge, day, Empty, Panel, Table, td, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Row { id: string; name: string; status: string; rate_per_1000_cents: number; payout_method: string; to_confirm: number; owed_cents: number; prepared: { id: string; amount_cents: number } | null; paid_cents: number; first_choice: boolean }
interface Run { id: string; run_date: string; area: string }
interface List { to_confirm: number; owed_cents: number; prepared_cents: number; default_rate: number; runs: Run[]; rows: Row[] }
export const dynamic = 'force-dynamic'
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

// Distributors (0056): the people who deliver the door hangers. Operations records each drop with its proof, someone
// else confirms it, Finance prepares the payout and an Admin sends the money by hand and records it.
export default async function Distributors() {
  const staff = await requireStaff('/staff/distributors')
  if (staff.role === 'sales') return <NotForRole title="Distributors" who="Operations and Finance" />
  const d = await door<List>(staff, 'staff_read', 'distributors')
  const ops = staff.role === 'admin' || staff.role === 'ops'
  const active = d.rows.filter((r) => r.status !== 'ended')
  return (
    <>
      <Live topics={['runs', 'money']} />
      <Title sub={`${d.to_confirm} ${d.to_confirm === 1 ? 'drop' : 'drops'} to confirm. Confirmed, not paid: ${dollarsCents(d.owed_cents)}. Prepared for an Admin to send: ${dollarsCents(d.prepared_cents)}.`}>Distributors</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Distributors">
          {d.rows.length === 0 ? <Empty>No distributors yet. Add the first one here.</Empty> : (
            <Table head={['Distributor', 'State', 'Rate', 'To confirm', 'Pay']} label="Distributors">
              {d.rows.map((r) => (
                <tr key={r.id} data-testid="distributor-row" className="border-t border-border">
                  <td className={td}><Link className="font-semibold underline" href={`/staff/distributors/${r.id}`} data-guide="distributor-open">{r.name}</Link><span className="block text-xs text-mid">{PAYOUT_METHOD[r.payout_method] ?? r.payout_method}{r.first_choice ? '. First choice for routes' : ''}</span></td>
                  <td className={td}><Badge status={r.status} /></td>
                  <td className={td}>{dollarsCents(r.rate_per_1000_cents)} per 1,000 doors</td>
                  <td className={td}>{r.to_confirm}</td>
                  <td className={td}>{r.owed_cents ? <span className="block">Owed {dollarsCents(r.owed_cents)}</span> : null}{r.prepared ? <span className="block">Prepared {dollarsCents(r.prepared.amount_cents)}</span> : null}<span className="block text-xs text-mid">Paid {dollarsCents(r.paid_cents)}</span></td>
                </tr>))}
            </Table>)}
        </Panel>
        {ops && (
          <div className="space-y-5">
            {active.length > 0 && (
              <Panel title="Record a drop">
                <Act action="distributor_drop_add" label="Record the drop" className="space-y-3">
                  <div><label className={lbl} htmlFor="distributor_id">Distributor</label><select id="distributor_id" name="distributor_id" required className={sinput}>{active.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
                  <div><label className={lbl} htmlFor="run_id">Run (optional)</label><select id="run_id" name="run_id" className={sinput} defaultValue=""><option value="">Not linked to a run</option>{d.runs.map((r) => <option key={r.id} value={r.id}>{day(r.run_date)}, {r.area}</option>)}</select></div>
                  <div><label className={lbl} htmlFor="drop_on">Delivery date</label><input id="drop_on" name="drop_on" type="date" required className={sinput} /></div>
                  <div><label className={lbl} htmlFor="doors">Doors delivered</label><input id="doors" name="doors" inputMode="numeric" pattern="[0-9]*" required className={sinput} /></div>
                  <div><label className={lbl} htmlFor="proof">Where the proof is</label><input id="proof" name="proof" maxLength={1000} required placeholder="Photos in the run, GPS map, tracker sheet" className={sinput} /></div>
                  <p className="text-xs text-mid">Someone other than you confirms the drop before it is paid.</p>
                </Act>
              </Panel>)}
            <Panel title="Add a distributor">
              <Act action="distributor_save" label="Add the distributor" className="space-y-3">
                <div><label className={lbl} htmlFor="name">Name</label><input id="name" name="name" maxLength={120} required className={sinput} /></div>
                <div><label className={lbl} htmlFor="email">Email (their statement link goes here)</label><input id="email" name="email" type="email" maxLength={200} className={sinput} /></div>
                <div><label className={lbl} htmlFor="phone">Phone</label><input id="phone" name="phone" type="tel" maxLength={40} className={sinput} /></div>
                <div><label className={lbl} htmlFor="payout_method">Paid by</label><select id="payout_method" name="payout_method" className={sinput} defaultValue="etransfer">{Object.entries(PAYOUT_METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                {staff.role === 'admin' && <div><label className={lbl} htmlFor="rate">Rate per 1,000 doors, dollars</label><input id="rate" name="rate" inputMode="decimal" defaultValue={String(d.default_rate / 100)} className={sinput} /></div>}
                <p className="text-xs text-mid">{staff.role === 'admin' ? 'Leave the rate as it is to use the standard rate.' : `New distributors start on the standard rate of ${dollarsCents(d.default_rate)} per 1,000 doors. An Admin can change it.`}</p>
              </Act>
            </Panel>
          </div>)}
      </div>
    </>
  )
}
