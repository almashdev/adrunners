import { PlaceInput } from '@/features/forms/AddressFill'
import Link from 'next/link'
import { NotForRole } from '@/features/staff/NotForRole'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { PARTNER_KINDS, PAYOUT_METHOD } from '@/features/partners/model'
import { Badge, Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface Row { id: string; created_at: string; kind: keyof typeof PARTNER_KINDS; status: string; business_name: string; contact_name: string | null; city: string | null; code: string; source: string
  rate_text: string; slots: number; to_approve_cents: number; owed_cents: number; paid_cents: number }
interface List { pending: number; to_approve_cents: number; owed_cents: number; defaults: { flat_cents: number; rate_bp: number }; rows: Row[] }
export const dynamic = 'force-dynamic'
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

// Referral partners (0055): businesses that send us advertisers. Sales adds and checks them, an Admin approves them and
// sets the rate, Finance approves the fees and prepares payouts, and an Admin records each payout sent by hand.
export default async function ReferralPartners() {
  const staff = await requireStaff('/staff/referral-partners')
  if (staff.role === 'ops') return <NotForRole title="Referral partners" who="Sales and Finance" />
  const d = await door<List>(staff, 'staff_read', 'referral_partners')
  const admin = staff.role === 'admin'
  return (
    <>
      <Live topics={['leads', 'money']} />
      <Title sub={`${d.pending} waiting for approval. Fees waiting for approval: ${dollarsCents(d.to_approve_cents)}. Approved, to pay: ${dollarsCents(d.owed_cents)}.`}>Referral partners</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Partners">
          {d.rows.length === 0 ? <Empty>No partners yet. They sign up on the website, or add one here.</Empty> : (
            <Table head={['Partner', 'State', 'Code and rate', 'Slots', 'Fees']} label="Referral partners">
              {d.rows.map((r) => (
                <tr key={r.id} data-testid="partner-row" className="border-t border-border">
                  <td className={td}><Link className="font-semibold underline" href={`/staff/referral-partners/${r.id}`}>{r.business_name}</Link>
                    <span className="block text-xs text-mid">{PARTNER_KINDS[r.kind] ?? r.kind}{r.city ? `, ${r.city}` : ''}. {r.source === 'signup' ? 'Signed up' : 'Added by staff'} {when(r.created_at)}</span></td>
                  <td className={td}><Badge status={r.status === 'active' ? 'approved' : r.status === 'pending' ? 'new' : r.status} /></td>
                  <td className={td}>{r.code}<span className="block text-xs text-mid">{r.rate_text}</span></td>
                  <td className={td}>{r.slots}</td>
                  <td className={td}>{r.to_approve_cents ? <span className="block">To approve {dollarsCents(r.to_approve_cents)}</span> : null}{r.owed_cents ? <span className="block">To pay {dollarsCents(r.owed_cents)}</span> : null}<span className="block text-xs text-mid">Paid {dollarsCents(r.paid_cents)}</span></td>
                </tr>))}
            </Table>)}
        </Panel>
        {staff.role !== 'finance' && (
          <Panel title="Add a partner">
            <Act action="referral_partner_save" label="Add the partner" className="space-y-3">
              <div><label className={lbl} htmlFor="kind">Kind</label><select id="kind" name="kind" className={sinput} defaultValue="business">{Object.entries(PARTNER_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label className={lbl} htmlFor="business_name">Business name</label><input id="business_name" name="business_name" maxLength={120} required className={sinput} /></div>
              <div><label className={lbl} htmlFor="contact_name">Contact name</label><input id="contact_name" name="contact_name" maxLength={120} className={sinput} /></div>
              <div><label className={lbl} htmlFor="email">Email (their link goes here)</label><input id="email" name="email" type="email" maxLength={200} className={sinput} /></div>
              <div><label className={lbl} htmlFor="phone">Phone</label><input id="phone" name="phone" type="tel" maxLength={40} className={sinput} /></div>
              <div><label className={lbl} htmlFor="city">City</label><PlaceInput id="city" name="city" maxLength={80} className={sinput} /></div>
              <div><label className={lbl} htmlFor="payout_method">Paid by</label><select id="payout_method" name="payout_method" className={sinput} defaultValue="etransfer">{Object.entries(PAYOUT_METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              {admin && <div><label className={lbl} htmlFor="flat">Fee per slot, dollars</label><input id="flat" name="flat" inputMode="decimal" defaultValue={String(d.defaults.flat_cents / 100)} className={sinput} /></div>}
              <p className="text-xs text-mid">{admin ? 'An Admin adds the partner as active and they get their link by email at once.' : 'The partner waits for an Admin to approve them and set the rate.'}</p>
            </Act>
          </Panel>)}
      </div>
    </>
  )
}
