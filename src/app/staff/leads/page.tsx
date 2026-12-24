import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Badge, Empty, STATUS_WORD, Table, td, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'
import { CallButton } from '@/features/staff/CallButton'
import { emailLead } from '@/server/actions/staff'
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box'
import '@almash/kit/ui/lead-email.css'
import { LeadDashboard } from '@almash/kit/lead-dashboard/view'
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard'
import '@almash/kit/lead-dashboard/lead-dashboard.css'

interface Lead { source_label?: string | null; repeat_of?: string | null; repeat_of_name?: string | null; id: string; created_at: string; status: string; kind: string; name: string | null; business_name: string | null; email: string | null; phone: string | null; message: string | null; path: string | null; owner: string | null; owner_id: string | null; booking_id: string | null; next: string[] }
const KIND: Record<string, string> = { contact: 'Contact form', estimate: 'Estimate', slot_request: 'Slot request', place_lead: 'Search page' }

export default async function Leads({ searchParams }: { searchParams: Promise<{ view?: string; range?: string }> }) {
  const staff = await requireStaff('/staff/leads')
  const mayMail = staff.role === 'admin' || staff.role === 'sales'
  const q = await searchParams, mayDash = staff.role !== 'ops', dash = mayDash && q.view === 'dashboard'
  const views = mayDash && <nav aria-label="Views" className="mb-4 flex flex-wrap gap-2 text-sm font-semibold">{([['/staff/leads', 'List', !dash], ['/staff/leads?view=dashboard', 'Dashboard', dash]] as const).map(([href, label, on]) => <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`rounded-full border px-4 py-2 ${on ? 'border-black bg-black text-white' : 'border-border bg-white'}`}>{label}</Link>)}</nav>
  if (dash) {
    const d = await door<LeadDashboardData>(staff, 'staff_read', 'lead_dashboard', { range: rangeOf(q.range) })
    return <><Live topics={['leads']} /><Title sub="Every way people reach us, and what became of them.">Leads</Title>{views}<LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: 'Slot requests', win: 'Paid runs' }} /></>
  }
  const [rows, { line }] = await Promise.all([door<Lead[]>(staff, 'staff_read', 'leads'), door<{ line: string }>(staff, 'staff_read', 'calls')])
  return (
    <>
      <Live topics={['leads']} />
      <Title sub="One list for every form on the site, newest first. A lead without an owner is open to anyone in Sales.">Leads</Title>
      {views}
      {rows.length === 0 ? <Empty>No leads yet. Every form on the site lands here.</Empty> : (
        <Table head={['Who', 'Reach them', 'From', 'Message', 'Owner', 'Status', 'Move']}>
          {rows.map((l) => (
            <tr key={l.id} data-testid="lead-row">
              <td className={td}>{l.name}<span className="block text-xs text-mid">{l.business_name}</span><span className="block text-xs text-mid">{when(l.created_at)}</span></td>
              <td className={td}>{l.email && (mayMail ? <LeadEmailBox to={l.email} send={emailLead.bind(null, l.id)} /> : <span className="block">{l.email}</span>)}{l.phone && <span className="block">{l.phone}</span>}{l.phone && l.owner_id && <CallButton kind="lead" id={l.id} className="underline text-brand-dark" />}{l.phone && line && staff.role !== 'finance' && <Link className="block text-brand-dark underline" href={`/staff/phone?to=${encodeURIComponent(l.phone)}`}>Text</Link>}</td>
              <td className={td}>{KIND[l.kind] ?? l.kind}{l.booking_id && <Link className="block text-brand-dark underline" href={`/staff/bookings/${l.booking_id}`}>Open the request</Link>}<span className="block text-xs text-mid">{l.source_label ?? l.path}</span>{l.repeat_of && <span className="block text-xs font-semibold text-amber-800">Repeat of {l.repeat_of_name ?? 'an open lead'}</span>}{l.repeat_of && <Act action="lead_merge" hidden={{ id: l.id }} label="Merge" quiet />}</td>
              <td className={`${td} max-w-xs whitespace-pre-wrap`}>{l.message}</td>
              <td className={td}>{l.owner ?? <Act action="lead_take" hidden={{ id: l.id }} label="Take it" quiet />}</td>
              <td className={td}><Badge status={l.status} /></td>
              <td className={td}><div className="flex flex-wrap gap-1.5">{l.next.map((to) => <Act key={to} action="lead_status" hidden={{ id: l.id, to }} label={STATUS_WORD[to] ?? to} quiet />)}</div></td>
            </tr>
          ))}
        </Table>)}
    </>
  )
}
