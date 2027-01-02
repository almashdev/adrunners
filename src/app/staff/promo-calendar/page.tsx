import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { sinput } from '@/features/staff/styles'
import { ToRow } from '@/features/staff/ToRow'
import { day, Empty, Panel, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { promoCalendar, type CalendarEvent } from '@/server/greetings'
import { requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
const HOLD = { address: 'Nothing goes out until our own web address is set.', mail_address: 'Nothing goes out until our mailing address is typed in Settings.' } as const
const STATE = { waiting: 'Waits for an Admin', approved: 'Approved', sent: 'Sent', cancelled: 'Cancelled', missed: 'Not approved in time' } as const
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid', link = 'font-semibold text-brand-dark underline underline-offset-2'
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`
const offer = (e: CalendarEvent) => (e.percent_bp ? `${e.percent_bp / 100} percent off, up to ${dollarsCents(e.max_off_cents)}, for ${e.valid_days} days` : 'No discount')

const Preview = ({ text }: { text: string }) => <details className="mt-1"><summary className={`flex min-h-[44px] cursor-pointer items-center text-sm ${link}`}>See the email</summary><p className="whitespace-pre-wrap break-words rounded-xl border border-border bg-white p-3 text-sm text-black">{text}</p></details>

function Plan({ e, cap }: { e?: CalendarEvent; cap: number }) {
  const id = e?.id ?? 'new'
  return (
    <Act action="promo_event_save" hidden={e ? { id: e.id } : {}} label={e ? 'Save and ask again' : 'Plan it'} className="space-y-3">
      <div><label className={lbl} htmlFor={`k_${id}`}>Kind</label><select id={`k_${id}`} name="kind" defaultValue={e?.kind ?? 'sale'} className={sinput}><option value="sale">Sale</option><option value="event">Event</option></select></div>
      <div><label className={lbl} htmlFor={`n_${id}`}>Name, for us</label><input id={`n_${id}`} name="name" required maxLength={60} defaultValue={e?.name} className={sinput} placeholder="Spring sale" /></div>
      <div><label className={lbl} htmlFor={`d_${id}`}>Goes out on</label><input id={`d_${id}`} name="send_on" type="date" required defaultValue={e?.send_on} className={sinput} /></div>
      <div><label className={lbl} htmlFor={`s_${id}`}>Subject</label><input id={`s_${id}`} name="subject" required maxLength={80} defaultValue={e?.subject} className={sinput} /></div>
      <div><label className={lbl} htmlFor={`m_${id}`}>Message</label><textarea id={`m_${id}`} name="message" required rows={4} maxLength={600} defaultValue={e?.message} className={`${sinput} py-2`} /></div>
      <div className="grid grid-cols-3 items-end gap-2">
        <div><label className={lbl} htmlFor={`p_${id}`}>Percent off</label><input id={`p_${id}`} name="percent" inputMode="decimal" defaultValue={e?.percent_bp ? e.percent_bp / 100 : ''} className={sinput} /></div>
        <div><label className={lbl} htmlFor={`o_${id}`}>Most, in $</label><input id={`o_${id}`} name="most" inputMode="decimal" defaultValue={e?.max_off_cents ? e.max_off_cents / 100 : ''} className={sinput} /></div>
        <div><label className={lbl} htmlFor={`v_${id}`}>Days it works</label><input id={`v_${id}`} name="valid_days" inputMode="numeric" defaultValue={e?.valid_days ?? 14} className={sinput} /></div>
      </div>
      <p className="text-sm text-mid">A sale takes off {cap / 100} percent at most. An event may have no discount: leave both boxes empty.</p>
    </Act>
  )
}

// The emails that go to many advertisers, by day (0215). Sales and Admins plan; an Admin approves the exact words; nothing leaves before.
export default async function PromoCalendarPage() {
  const staff = await requireStaff('/staff/promo-calendar')
  if (staff.role !== 'admin' && staff.role !== 'sales') return <NotForRole title="Promo calendar" who="Sales and administrators" />
  const d = await promoCalendar(staff), admin = staff.role === 'admin', coming = d.events.filter((e) => e.status === 'waiting' || e.status === 'approved'), past = d.events.filter((e) => !coming.includes(e)).reverse()
  const row = (e: CalendarEvent) => (
    <li key={e.id} id={`e-${e.id}`} data-row={e.id} data-testid="promo-event" className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1"><p className="font-semibold text-black">{day(e.send_on)}: {e.name}</p><span className={`text-sm ${e.status === 'waiting' ? 'font-semibold text-black' : 'text-mid'}`}>{STATE[e.status]}</span></div>
      <p className="text-sm text-mid">{e.kind === 'sale' ? 'Sale' : 'Event'}. {offer(e)}. {e.chosen ? `${e.queued} of ${people(e.chosen)} emailed` : e.status === 'sent' ? 'Nobody to email that day' : coming.includes(e) ? `Goes to ${people(d.people)}` : 'Nothing went out'}.{e.by ? ` Planned by ${e.by}.` : ''}{e.approved_by ? ` Approved by ${e.approved_by}.` : ''}</p>
      <Preview text={e.text} />
      <div className="mt-2 flex flex-wrap items-start gap-3">
        {admin && e.status === 'waiting' && <Act action="promo_event_act" hidden={{ id: e.id, what: 'approve', version: String(e.version) }} label="Approve these words" />}
        {(admin || e.mine) && (coming.includes(e) || (e.status === 'sent' && e.queued < e.chosen)) && <Act action="promo_event_act" hidden={{ id: e.id, what: 'cancel' }} label="Cancel it" quiet />}
      </div>
      {coming.includes(e) && <details className="mt-1"><summary className={`flex min-h-[44px] cursor-pointer items-center text-sm ${link}`}>Change it</summary><div className="pt-2"><Plan key={e.version} e={e} cap={d.cap_bp} /></div></details>}
    </li>)
  return (
    <>
      <Live topics={['settings']} /><ToRow />
      <Title sub="Emails to advertisers by day. An Admin approves each sale and event first.">Promo calendar</Title>
      {d.hold && <p role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-black">{HOLD[d.hold]}</p>}
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5 [&>*]:min-w-0">
          <Panel title="Sales and events">{coming.length ? <ul className="divide-y divide-border">{coming.map(row)}</ul> : <Empty>Nothing is planned.</Empty>}</Panel>
          <Panel title="Greetings in the next 120 days">
            {!d.greetings_on && <p className="mb-2 text-sm text-black">The greetings are switched off. An Admin switches them on under <Link className={link} href="/staff/promos?tab=greetings">Promo codes</Link>.</p>}
            {d.greetings.length ? <ul className="divide-y divide-border">{d.greetings.map((g) => <li key={g.code + g.send_on} className="py-3"><p className="font-semibold text-black">{day(g.send_on)}: {g.name}</p><p className="text-sm text-mid">{g.subject}. {d.greetings_on ? `Goes to ${people(d.people)}, and to distributors as words only.` : 'Off.'}</p><Preview text={g.text} /></li>)}</ul> : <Empty>No holiday is close.</Empty>}
          </Panel>
          {past.length > 0 && <Panel title="Last 60 days"><ul className="divide-y divide-border">{past.map(row)}</ul></Panel>}
        </div>
        <div className="space-y-5 [&>*]:min-w-0">
          <Panel title="Plan a sale or an event"><Plan cap={d.cap_bp} /></Panel>
          <Panel title="New run dates by email"><div id="run-news"><p className="text-sm text-black">{d.run_news.on ? `${people(d.run_news.people)} asked to hear about new dates and areas.` : 'Off. An Admin switches it on in Settings, then people can ask for new dates on the website and in the app.'}</p></div></Panel>
        </div>
      </div>
    </>
  )
}
