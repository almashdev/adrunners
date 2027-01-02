import { PhoneNumber } from '@/features/staff/PhoneNumber'
import Link from 'next/link'
import { e164 } from '@almash/kit/comms'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { BookedCalls } from '@/features/calls/BookedCalls'
import type { StaffCalls } from '@/features/calls/model'
import type { Person } from '@/features/staff/Phone'
import { Badge, Empty, Panel, Records, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Thread { id: string; phone: string; last_at: string; unread: number; opted_out: boolean; name: string | null; business_name: string | null; last: { body: string; direction: string } | null; missed: boolean }
interface Event { type: 'text' | 'call'; id: string; at: string; direction: 'in' | 'out'; body?: string; by?: string | null; status?: string; why?: string | null; missed?: boolean; seconds?: number | null }
interface Detail { id: string; phone: string; opted_out: boolean; person: Person; events: Event[]; notes: Array<{ id: string; body: string; at: string; by: string }> }

// Texts and calls: one thread per phone number, on the shared line. Texts leave through the hub and are signed with
// the sender's first name. Until the hub gives this app the shared number, the page says so and sending stays off.
export default async function PhonePage({ searchParams }: { searchParams: Promise<{ thread?: string; to?: string; call?: string }> }) {
  const q = await searchParams
  const staff = await requireStaff('/staff/phone')
  const canSend = staff.role !== 'finance'
  const [threads, calls, booked] = await Promise.all([door<Thread[]>(staff, 'staff_read', 'threads'), door<{ line: string }>(staff, 'staff_read', 'calls'), canSend ? door<StaffCalls>(staff, 'staff_read', 'call_bookings') : null])
  const to = q.to ? e164(q.to) : null
  const known = to ? threads.find((t) => t.phone === to) : undefined
  const openId = /^[0-9a-f-]{36}$/.test(q.thread ?? '') ? q.thread! : known?.id
  const detail = openId ? await door<Detail | null>(staff, 'staff_read', 'thread', { id: openId }) : null
  const lineOn = !!calls.line
  return (
    <>
      <Live topics={['texts', 'calls']} />
      <Title sub={lineOn ? `Shared line ${calls.line}. Greet callers with your own name.` : 'The shared phone line is not connected yet. Calls and texts appear here once the Almash hub provides the number.'}>Texts and calls</Title>
      {booked && <BookedCalls data={booked} open={q.call} />}
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Panel title="Threads">
          {threads.length === 0 ? <p className="text-sm text-mid">No calls or texts yet.</p> : (
            <Records id="threads" className="divide-y divide-border" testId="threads">
              {threads.map((t) => (
                <li key={t.id}>
                  <Link href={`/staff/phone?thread=${t.id}`} aria-current={t.id === openId ? 'true' : undefined} className={`block rounded-lg px-2 py-2.5 ${t.id === openId ? 'bg-brand-light' : 'hover:bg-cream'}`}>
                    <span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-black">{t.name ?? t.phone}</span>{t.unread > 0 && <span className="rounded-full bg-brand-dark px-1.5 text-xs font-semibold text-white">{t.unread}<span className="sr-only"> unread</span></span>}</span>
                    <span className="block truncate text-xs text-mid">{t.missed ? 'Missed call. ' : ''}{t.last ? `${t.last.direction === 'out' ? 'You: ' : ''}${t.last.body}` : t.phone}</span>
                    <span className="block text-xs text-mid">{when(t.last_at)}</span>
                  </Link>
                </li>))}
            </Records>)}
        </Panel>
        <div className="space-y-5">
          {!detail && !to && <Empty>Pick a thread, or use a Text button on a slot request or a lead to start one.</Empty>}
          {!detail && to && (
            <Panel title={`New text to ${to}`}>
              {canSend && lineOn ? (
                <Act action="text_send" hidden={{ phone: to }} label="Send text" className="space-y-2"><label className="sr-only" htmlFor="body-new">Text</label><textarea id="body-new" name="body" rows={3} maxLength={600} required className={`${sinput} py-2`} placeholder="Your first name is added at the end." /></Act>
              ) : <p className="text-sm text-mid">{lineOn ? 'Finance staff read here.' : 'Texts can be sent once the shared line is connected.'}</p>}
            </Panel>)}
          {detail && (
            <>
              <Panel title={detail.person.name ?? detail.phone}>
                <p className="text-sm text-mid">{detail.person.business_name ? `${detail.person.business_name}, ` : ''}<PhoneNumber phone={detail.phone} kind="thread" id={detail.id} />{detail.opted_out ? '. Opted out of marketing texts (STOP).' : ''}</p>
                {detail.person.items.length > 0 && <ul className="mt-2 space-y-1 text-sm">{detail.person.items.map((i) => <li key={i.id}><Link href={i.url} className="font-medium text-brand-dark underline underline-offset-2">{i.label}</Link> <Badge status={i.status} /></li>)}</ul>}
                {!detail.person.known && <p className="mt-2 text-sm text-mid">No AdRunners record has this number yet.</p>}
              </Panel>
              <Panel title="Conversation">
                {detail.events.length === 0 ? <p className="text-sm text-mid">Nothing yet.</p> : (
                  <ol className="space-y-2" data-testid="thread-events">
                    {detail.events.map((e) => e.type === 'call' ? (
                      <li key={`c${e.id}`} className="text-center text-xs text-mid">{e.missed ? 'Missed call' : e.direction === 'in' ? 'Call in' : 'Call out'}{e.seconds ? `, ${Math.ceil(e.seconds / 60)} min` : ''}, {when(e.at)}</li>
                    ) : (
                      <li key={`t${e.id}`} className={`flex ${e.direction === 'out' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${e.direction === 'out' ? 'bg-brand-light text-black' : 'bg-cream text-black'}`}>
                          <p className="whitespace-pre-wrap break-words">{e.body}</p>
                          <p className="mt-1 text-xs text-mid">{e.direction === 'out' ? `${e.by ?? 'Staff'}, ` : ''}{when(e.at)}{e.status === 'queued' ? ', waiting to send' : e.status === 'failed' || e.status === 'dropped' ? `, not sent${e.why ? `. ${e.why}` : ''}` : ''}</p>
                        </div>
                      </li>))}
                  </ol>)}
                {canSend && lineOn ? (
                  <Act action="text_send" hidden={{ thread: detail.id }} label="Send text" className="mt-4 space-y-2"><label className="sr-only" htmlFor="body">Text</label><textarea id="body" name="body" rows={3} maxLength={600} required className={`${sinput} py-2`} placeholder="Your first name is added at the end." /></Act>
                ) : <p className="mt-4 text-sm text-mid">{lineOn ? 'Finance staff read here.' : 'Texts can be sent once the shared line is connected.'}</p>}
                {detail.events.some((e) => e.direction === 'in') && <Act action="thread_read" hidden={{ id: detail.id }} label="Mark as read" quiet className="mt-2" />}
              </Panel>
              <Panel title="Notes">
                {canSend && <Act action="phone_note" hidden={{ thread: detail.id }} label="Add note" className="space-y-2"><label className="sr-only" htmlFor="pnote">Note</label><textarea id="pnote" name="body" rows={2} maxLength={4000} className={`${sinput} py-2`} placeholder="What was said, what is next" /></Act>}
                <ul className="mt-3 divide-y divide-border">{detail.notes.map((n) => <li key={n.id} className="py-2 text-sm"><p className="whitespace-pre-wrap text-black">{n.body}</p><p className="text-xs text-mid">{n.by}, {when(n.at)}</p></li>)}</ul>
              </Panel>
            </>)}
        </div>
      </div>
    </>
  )
}
