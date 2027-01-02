import { PhoneNumber } from '@/features/staff/PhoneNumber'
import { phoneHidden } from '@/features/staff/phone-hidden'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Flame } from 'lucide-react'
import { Act } from '@/features/staff/Act'
import { sbtn, sbtn2, sinput, spick } from '@/features/staff/styles'
import { heatWord } from '@/features/staff/desk-view'
import { ExportLink } from '@/features/staff/ExportLink'
import { Live } from '@/features/staff/Live'
import { Badge, Empty, Records, STATUS_WORD, Title, when } from '@/features/staff/ui'
import { TestBadge, TestMark } from '@/features/staff/TestMark'
import { door, requireStaff } from '@/server/staff'
import { CallButton } from '@/features/staff/CallButton'
import { CallFirst, NoCall, type CallFirstState } from '@/features/staff/CallFirst'
import { callResult, addLeadAddress, emailLead } from '@/server/actions/staff'
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box'
import '@almash/kit/ui/lead-email.css'
import { CallResult } from '@almash/kit/leads/call'
import { nextLine } from '@almash/kit/leads'
import '@almash/kit/leads/leads.css'
import { LeadDashboard } from '@almash/kit/lead-dashboard/view'
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard'
import '@almash/kit/lead-dashboard/lead-dashboard.css'

interface Lead { is_test?: boolean; offered?: { name: string; until: string; mine: boolean } | null; keep_until?: string | null; wants?: string | null; follow_up_at?: string | null; areas?: Array<{ slug: string; name: string }> | null; source_label?: string | null; repeat_of?: string | null; repeat_of_name?: string | null; id: string; created_at: string; status: string; kind: string; name: string | null; business_name: string | null; email: string | null; phone: string | null; message: string | null; path: string | null; owner: string | null; owner_id: string | null; booking_id: string | null; next: string[]; heat: number; why: string[]; repeats?: number; no_call: boolean; call_first: CallFirstState | null }
const KIND: Record<string, string> = { contact: 'Contact form', estimate: 'Estimate', slot_request: 'Slot request', place_lead: 'Search page', unfinished: 'Unfinished form', missed_call: 'Missed call' }

export default async function Leads({ searchParams }: { searchParams: Promise<{ view?: string; range?: string; call?: string; lead?: string }> }) {
  const staff = await requireStaff('/staff/leads')
  const mayMail = staff.role === 'admin' || staff.role === 'sales'
  const q = await searchParams
  if (q.lead) redirect(`/staff/leads?on=${encodeURIComponent(q.lead)}`) // an alert names its lead this way: the list opens at that lead
  const mayDash = staff.role !== 'ops', dash = mayDash && q.view === 'dashboard'
  const views = mayDash && <nav aria-label="Views" className="mb-4 flex flex-wrap gap-2">{([['/staff/leads', 'List', !dash], ['/staff/leads?view=dashboard', 'Dashboard', dash]] as const).map(([href, label, on]) => <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={spick(on)}>{label}</Link>)}</nav>
  if (dash) {
    const d = await door<LeadDashboardData>(staff, 'staff_read', 'lead_dashboard', { range: rangeOf(q.range) })
    return <><Live topics={['leads']} /><Title sub="Every way people reach us, and what became of them.">Leads</Title>{views}<LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: 'Slot requests', win: 'Paid runs' }} /></>
  }
  const [rows, { line }] = await Promise.all([door<Lead[]>(staff, 'staff_read', 'leads'), door<{ line: string }>(staff, 'staff_read', 'calls')])
  const tests = rows.filter((l) => l.is_test), real = rows.filter((l) => !l.is_test)
  const open = real.filter((l) => l.heat > 0), spam = real.filter((l) => l.status === 'spam'), closed = real.filter((l) => l.heat <= 0 && l.status !== 'spam')
  const first = (l: Lead) => mayMail && !!l.email && !!l.call_first   // the call comes before the email
  const theirs = (l: Lead) => staff.role === 'sales' && !!l.offered && !l.offered.mine   // a colleague has it first for now
  const card = (l: Lead) => (
    <li key={l.id} id={`lead-${l.id}`} data-testid="lead-row" className="scroll-mt-20 rounded-xl border border-border bg-white p-4 target:border-brand-dark">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0"><p className="font-display text-lg font-bold text-black">{l.business_name ?? l.name ?? l.email ?? l.phone ?? 'A visitor'}</p><p className="text-sm text-mid">{[l.business_name ? l.name : null, l.wants === 'deliver' ? 'Wants to deliver for us' : KIND[l.kind] ?? l.kind, when(l.created_at)].filter(Boolean).join(', ')}</p></div>
        <p className="flex items-center gap-2">{l.heat > 0 && Heat({ score: l.heat })}{l.is_test && <TestBadge />}<Badge status={l.status} /></p>
      </div>
      {l.why.length > 0 && <p className="mt-1 text-sm font-semibold text-black" data-testid="lead-why">{l.why.join(', ')}</p>}
      {nextLine(l) && <p className="mt-1 text-sm font-semibold text-black">{nextLine(l)}</p>}
      {l.offered && <p className="mt-1 text-sm text-black" data-testid="lead-offered">{l.offered.mine ? `Until ${when(l.offered.until)} you have this lead first: you know this advertiser.` : `Until ${when(l.offered.until)} this lead is offered to ${l.offered.name}, who knows this advertiser. Then it opens to everybody in Sales.`}</p>}
      {l.keep_until && l.owner && <p className="mt-1 text-sm text-mid" data-testid="lead-keep">{`${l.owner} has it until ${when(l.keep_until)} and keeps it once something is done. If not, it opens to everybody again.`}</p>}
      {l.kind === 'unfinished' && l.heat > 0 && <p className="mt-1 text-sm text-mid">They left their contact in a form and did not send it. Reach out once: say who you are, ask if something was unclear, and offer to finish it with them.</p>}
      {l.message && <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-black">{l.message}</p>}
      {l.wants === 'deliver' && ['new', 'contacted'].includes(l.status) && (staff.role === 'ops' || staff.role === 'admin') && <div className="mt-3 space-y-2 text-sm" data-testid="lead-deliver">
        <Act action="lead_deliver" hidden={{ id: l.id, what: 'accept' }} label="Accept as a distributor" />
        <Act action="lead_deliver" hidden={{ id: l.id, what: 'customer' }} label="They want to buy: give to Sales" quiet />
        <details><summary className="min-h-[44px] cursor-pointer py-2.5 font-semibold text-brand-dark">Say no</summary><Act action="lead_deliver" hidden={{ id: l.id, what: 'decline' }} label="Decline and tell them" quiet className="space-y-2">
          <label className="block font-semibold" htmlFor={`no-${l.id}`}>Reason (they read this, you can leave it empty)</label><input id={`no-${l.id}`} name="reason" maxLength={500} className={sinput} /></Act></details></div>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {l.booking_id && <Link className={sbtn} href={`/staff/bookings/${l.booking_id}`} data-guide="lead-request">Open the request</Link>}
        {l.phone && l.owner_id && !l.no_call && !first(l) && <CallButton kind="lead" id={l.id} className={sbtn2} />}
        {l.phone && !phoneHidden(l.phone) && line && staff.role !== 'finance' && <Link className={sbtn2} href={`/staff/phone?to=${encodeURIComponent(l.phone)}`}>Text</Link>}
        {l.email && !mayMail && <a className={sbtn2} href={`mailto:${l.email}`}>Email</a>}
        {l.email && !theirs(l) && ['new', 'contacted'].includes(l.status) && (staff.role === 'admin' || staff.role === (l.wants === 'deliver' ? 'ops' : 'sales')) && <Act action="call_link_send" hidden={{ id: l.id }} label="Email the link to book a call" quiet />}
        {!l.owner && staff.role !== 'finance' && !first(l) && !theirs(l) && <Act action="lead_take" guide="lead-take" hidden={{ id: l.id }} label="Take it" quiet />}
      </div>
      {theirs(l) ? null : first(l) ? <CallFirst s={l.call_first!} /> : mayMail && (l.email || ['new', 'contacted'].includes(l.status)) && <div className="mt-2 text-sm"><LeadEmailBox to={l.email} add={addLeadAddress.bind(null, l.id)} send={emailLead.bind(null, l.id)} /></div>}
      {l.phone && !l.no_call && !first(l) && !theirs(l) && ['new', 'contacted'].includes(l.status) && mayMail && <details className="mt-2"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">After the call: say how it went</summary><CallResult id={l.id} act={callResult} /></details>}
      {l.areas && !l.wants && mayMail && !theirs(l) && <details className="mt-2"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Make an offer</summary>
        <Act action="lead_request" hidden={{ id: l.id }} label="Start the request" className="space-y-2 text-sm"><label className="block font-semibold" htmlFor={`area-${l.id}`}>Area</label>
          <select id={`area-${l.id}`} name="area" required defaultValue="" className={sinput}><option value="" disabled>Pick an area</option>{l.areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select>
          <p className="text-mid">This makes a slot request from the lead. Open it to pick the run and send the quote. Nothing is sent to them yet.</p></Act></details>}
      <details className="mt-2"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-brand-dark">Details and status</summary>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">{([['Email', l.email], ['Phone', l.phone], ['Owner', l.owner ?? 'Nobody yet'], ['Came from', l.source_label ?? l.path]] as Array<[string, string | null | undefined]>).filter((f) => f[1]).map(([k, v]) => <div key={k}><dt className="text-xs font-semibold text-mid">{k}</dt><dd className="break-words text-black">{k === 'Phone' ? <PhoneNumber phone={v!} kind="lead" id={l.id} /> : v}</dd></div>)}</dl>
        {l.message && l.message.length > 180 && <p className="mt-2 whitespace-pre-wrap text-sm text-black">{l.message}</p>}
        {l.repeat_of && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-amber-900">Repeat of {l.repeat_of_name ?? 'an open lead'}{staff.role !== 'finance' && <Act action="lead_merge" hidden={{ id: l.id }} label="Merge" quiet />}</div>}
        {l.phone && !first(l) && mayMail && ['new', 'contacted'].includes(l.status) && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">{l.no_call && <span className="font-semibold text-black">They asked us not to call.</span>}<NoCall id={l.id} on={!l.no_call} /></div>}
        {l.next.length > 0 && staff.role !== 'finance' && !theirs(l) && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-mid">Mark as</span>{l.next.map((to) => <Act key={to} action="lead_status" hidden={{ id: l.id, to }} label={to === 'new' ? 'Not spam' : STATUS_WORD[to] ?? to} quiet />)}</div>}
        {staff.role === 'admin' && (l.is_test || ['new', 'contacted', 'spam'].includes(l.status)) && <div className="mt-3"><TestMark kind="lead" id={l.id} on={!!l.is_test} /></div>}
      </details>
    </li>)
  return (
    <>
      <Live topics={['leads']} />
      <Title sub="Hottest first, with the reason. A lead without an owner is open to anyone in Sales.">Leads</Title>
      {views}
      {q.call === 'no' && <p role="alert" className="mb-4 text-sm font-semibold text-red-700">The call result was not saved. The lead may have changed: look at its status, then try again.</p>}
      {rows.length > 0 && <ExportLink kind="leads" role={staff.role} />}
      {rows.length === 0 ? <Empty>No leads yet. See where people are under <Link href="/staff/visitors" className="font-semibold text-brand-dark underline underline-offset-2">Visitors</Link>.</Empty>
        : open.length === 0 ? <Empty>Every lead has an outcome. New ones land here on their own.</Empty> : <Records id="leads" className="space-y-3">{open.map(card)}</Records>}
      {spam.length > 0 && <details className="mt-6" data-testid="leads-spam"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-black">Spam ({spam.length})</summary><p className="text-sm text-mid">A real person in here? Open Details and status and press Not spam.</p><Records id="leads-spam" className="mt-2 space-y-3">{spam.map(card)}</Records></details>}
      {tests.length > 0 && <details className="mt-6" data-testid="leads-tests"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-black">Tests ({tests.length})</summary><Records id="leads-tests" className="mt-2 space-y-3">{tests.map(card)}</Records></details>}
      {closed.length > 0 && <details className="mt-6"><summary className="min-h-[44px] cursor-pointer py-2.5 text-sm font-semibold text-black">Closed or booked ({closed.length})</summary><Records id="leads-closed" className="mt-2 space-y-3">{closed.map(card)}</Records></details>}
    </>
  )
}

const Heat = ({ score }: { score: number }) => { const w = heatWord(score); return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${w === 'Hot' ? 'bg-red-700 text-white' : w === 'Warm' ? 'bg-amber-100 text-amber-900' : 'bg-neutral-200 text-neutral-700'}`}>{w === 'Hot' && <Flame aria-hidden className="size-3.5" />}{w}</span> }
