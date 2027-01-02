import { PhoneNumber } from '@/features/staff/PhoneNumber'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { CallFirst, type CallFirstState } from '@/features/staff/CallFirst'
import { History } from '@almash/kit/inbox/History'
import '@almash/kit/inbox/inbox.css'
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box'
import '@almash/kit/ui/lead-email.css'
import { emailLead } from '@/server/actions/staff'
import { sinput } from '@/features/staff/styles'
import { Badge, day, Empty, Panel, Table, td, Title, when } from '@/features/staff/ui'
import { NOTICE_TITLE } from '@/emails/catalogue'
import { dollarsCents } from '@/lib/money'
import { Refusal } from '@/server/db'
import { StaffDataChecks } from '@/features/staff/DataChecks'
import { door, requireStaff } from '@/server/staff'

interface Adv { id: string; email: string | null; name: string | null; business_name: string | null; phone: string | null; postal_code: string | null; has_account: boolean; blocked: boolean; person_only: boolean; call_first: CallFirstState | null; created_at: string;
  bookings: Array<{ id: string; number: string; status: string; money?: string | null; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; artwork_status: string; proof_status: string; quote_cents: number | null; tax_cents: number | null; paid_cents: number; campaign: string | null }>;
  documents: Array<{ id: string; kind: string; subject: string; created_at: string }>; promos: Array<{ code: string; label: string; ends_at: string | null }>; rewards: { runs: number; bp: number; next_runs: number | null; next_bp: number | null } | null;
  checks: Array<{ code: string; level: string; title: string }>; data_checks?: unknown; terms: Array<{ version: number; at: string }> }

// View as an advertiser: what they see in their account, read only. Every view is written to the audit log.
export default async function ViewAs({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff('/staff/advertisers')
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const a = await door<Adv>(staff, 'staff_read', 'advertiser', { id }).catch((e) => { if (e instanceof Refusal) return null; throw e })
  if (!a) notFound()
  return (
    <>
      <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900" data-testid="view-as-banner">You are viewing this account as the advertiser sees it. Their own page cannot be changed from here, and this view is logged. <Link href="/staff/advertisers" className="underline">Back to advertisers</Link></p>
      <Title sub={<>{[a.name, a.email, a.postal_code].filter(Boolean).join(', ')}{a.phone ? <>, <PhoneNumber phone={a.phone} kind="advertiser" id={a.id} /></> : null}</>}>{a.business_name ?? a.name ?? 'Advertiser'}</Title>
      <div className="space-y-5">
        {staff.role !== 'finance' && a.email && !a.blocked && (a.call_first ? <CallFirst s={a.call_first} back={`/staff/advertisers/${a.id}`} /> : <LeadEmailBox to={a.email} send={emailLead.bind(null, `inbox:customer:${a.id}`)} />)}
        <StaffDataChecks issues={a.data_checks} who={a.business_name ?? a.name ?? 'the advertiser'} subject="advertiser" subjectId={a.id} canRemind={!!a.email && !a.blocked} />
        {staff.role !== 'finance' && !a.blocked && (
          <Panel title="Who writes to them">
            <p className="mb-2 text-sm text-mid"><strong className="text-black">{a.person_only ? 'Only a person writes to them.' : 'Reminders go out by themselves.'}</strong> People marked so get no reminder, digest, greeting or automatic text, and no agent writes to them. Sales gets a To do instead. Receipts, quotes, proofs and sign-in links still go.</p>
            <Act action="advertiser_person" hidden={{ id: a.id, on: a.person_only ? 'false' : 'true' }} label={a.person_only ? 'Send reminders again' : 'Only a person writes to them'} quiet />
          </Panel>)}
        <Panel title="Slot requests">
          {a.bookings.length === 0 ? <Empty>No slot requests.</Empty> : (
            <Table head={['Request', 'Status', 'Area and run', 'Slot', 'Price', 'Paid']}>
              {a.bookings.map((b) => (
                <tr key={b.id}><td className={td}><Link className="font-semibold underline" href={`/staff/bookings/${b.id}`}>{b.number}</Link><span className="block text-xs text-mid">{when(b.created_at)}</span></td><td className={td}><Badge status={b.status} /></td>
                  <td className={td}>{b.area}<span className="block text-xs text-mid">{b.run_date ? day(b.run_date) : 'No run yet'}</span></td><td className={td}>{b.slot_type}{b.quantity ? `, ${b.quantity.toLocaleString('en-CA')} doors` : ''}</td>
                  <td className={td}>{b.quote_cents ? dollarsCents(b.quote_cents + (b.tax_cents ?? 0)) : ''}</td><td className={td}>{dollarsCents(b.paid_cents)}{b.money && <span className="block text-xs font-semibold text-amber-900">{b.money}</span>}</td></tr>))}
            </Table>)}
        </Panel>
        {(staff.role !== 'finance' || a.bookings.some((b) => b.quote_cents != null)) && <Panel title="History"><History person={`customer:${a.id}`} titles={NOTICE_TITLE} /></Panel>}
        <Panel title="Documents and discounts">
          <ul className="space-y-1 text-sm">{a.documents.map((d) => <li key={d.id}><a className="underline" href={`/api/documents/${d.id}`}>{d.kind.includes('advertising_terms') ? `Signed advertising terms, ${d.subject}` : d.subject}</a> <span className="text-mid">{when(d.created_at)}</span></li>)}
            {a.rewards && a.rewards.bp > 0 && <li>Repeat advertiser: {a.rewards.runs} paid slots in 12 months, {a.rewards.bp / 100} percent off new quotes</li>}
            {a.promos.map((p) => <li key={p.code}><strong>{p.code}</strong>: {p.label}</li>)}{a.documents.length + a.promos.length === 0 && !a.rewards?.bp && <li className="text-mid">None.</li>}</ul>
          <p className="mt-2 text-xs text-mid">Terms agreed: {a.terms.length ? a.terms.map((t) => `version ${t.version}`).join(', ') : 'version 1 (the starting terms)'}</p>
        </Panel>
        {staff.role === 'admin' && !a.blocked && (
          <Panel title="Merge a duplicate (Admin)">
            <p className="mb-2 text-sm text-mid">Paste the id of the other record from its address bar. Its requests, payments and documents move here, and it closes.</p>
            <Act action="advertiser_merge" hidden={{ into: a.id }} label="Merge it into this one" quiet className="flex flex-wrap items-center gap-2"><input name="from" required pattern="[0-9a-f\-]{36}" placeholder="Id of the duplicate" aria-label="Id of the duplicate" className={`${sinput} sm:max-w-96`} />
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" className="size-5" />They are the same person</label></Act>
          </Panel>)}
      </div>
    </>
  )
}
