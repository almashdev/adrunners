import Link from 'next/link'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Bell, CalendarDays, CircleAlert, CircleCheck, CreditCard, Inbox, ListTodo, MailQuestion, MessageCircle, Printer, ReceiptText, ShieldAlert, Truck, Users, type LucideIcon } from 'lucide-react'
import { TodayHero } from '@almash/kit/ui/today'
import { age, compare, deskActions, deskLead, deskQueues, KIND_PAGE, LATE, numberText, type Desk } from '@/features/staff/desk-view'
import { DaySchedule } from '@/features/staff/DaySchedule'
import { Live } from '@/features/staff/Live'
import { sbtn2 } from '@/features/staff/styles'
import { Badge, day, Empty, FillBar } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

const ICON: Record<string, LucideIcon> = { todos: ListTodo, bookings: CalendarDays, leads: Users, approvals: CircleCheck, unanswered: MailQuestion, bills: ReceiptText, chat: MessageCircle, inbox: Inbox, print: Printer, distributors: Truck, incidents: ShieldAlert, disputes: CreditCard, alerts: Bell }
const today = new Intl.DateTimeFormat('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Toronto' })
const h2 = 'mb-3 font-display text-lg font-bold text-black'
const link = 'font-semibold text-brand-dark underline underline-offset-2'

// The desk of each role (0096): what is late, what to do next, the coming runs, then the numbers of the last 30 days.
export default async function StaffHome() {
  const staff = await requireStaff('/staff')
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const [d, counts] = await Promise.all([door<Desk>(staff, 'staff_read', 'desk').catch(() => null), door<Record<string, number>>(staff, 'staff_read', 'nav_counts').catch(() => ({}))])
  const week = d?.runs.some((r) => r.this_week)
  return (
    <>
      <Live topics={['bookings', 'leads', 'todos', 'runs', 'money', 'alerts', 'chat', 'phone']} />
      <TodayHero link={Link} eyebrow={today.format(new Date())} title="Overview" lead={d ? deskLead(d) : 'What needs a person, most urgent first.'} actions={deskActions(staff.role)}
        tiles={deskQueues(staff.role, counts).map(({ key, n, ...t }) => { const Icon = ICON[key]!; return { ...t, value: n, icon: <Icon /> } })} />
      {!d ? <p role="status" className="rounded-xl bg-brand-light px-4 py-3 text-sm text-black">Your list did not load this time. The page tries again in a moment.</p> : (
        <div className="space-y-8">
          {d.late.length > 0 && <section aria-labelledby="desk-late"><h2 id="desk-late" className={h2}>Late or not paid</h2>
            <ul className="today-tiles" data-testid="desk-late">
              {d.late.map((x) => <li key={x.key}><Link href={LATE[x.key]![1]} className="today-tile is-urgent"><span className="today-tile__label">{LATE[x.key]![0]}</span><span className="today-tile__value">{x.n}</span>{x.cents !== null && <span className="today-tile__note">{dollarsCents(x.cents)}</span>}</Link></li>)}
            </ul></section>}
          <section aria-labelledby="desk-next"><h2 id="desk-next" className={h2}>Do this next</h2>
            {d.next.length === 0 ? <Empty>Nothing is waiting for you. Good time to look at the <Link href="/staff/runs" className={link}>runs</Link> with open slots.</Empty> : (
              <ol className="today-rows rounded-xl border border-border bg-white px-4" data-testid="desk-next">
                {d.next.map((x) => { const waited = age(x.at), page = KIND_PAGE[x.kind]; return (
                  <li key={`${x.url}-${x.title}`} className="today-row">
                    <div className="today-row__main"><Link href={x.url} className="today-row__open">{x.late && <CircleAlert aria-hidden className="-mt-0.5 mr-1.5 inline size-4 text-red-700" />}{x.title}</Link>
                      <span className={`line-clamp-2 text-sm ${x.late ? 'text-red-700' : 'text-mid'}`}>{[x.due ? `${x.late ? 'Was due' : 'By'} ${day(x.due)}` : waited ? `Waiting ${waited}` : null, x.detail].filter(Boolean).join('. ')}</span></div>
                    {x.more > 0 && page && <div className="today-row__acts"><Link href={page[1]} className={sbtn2}>{x.more} more like this in {page[0]}</Link></div>}
                  </li>) })}
              </ol>)}
          </section>
          {d.days && <DaySchedule days={d.days} />}
          <section aria-labelledby="desk-runs"><h2 id="desk-runs" className={h2}>{week ? "This week's runs" : 'Next runs'}</h2>
            {d.runs.length === 0 ? <Empty>No runs are planned yet. They are planned each night, or add one under <Link href="/staff/runs" className={link}>Runs</Link>.</Empty> : (
              <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] xl:grid-cols-4">
                {d.runs.slice(0, week ? 8 : 4).map((r) => (<li key={r.id}><Link href={`/staff/runs/${r.id}`} className="staff-tile block h-full rounded-xl border border-border bg-white p-4"><span className="flex items-start justify-between gap-2"><span className="font-semibold text-black">{r.area}<span className="block text-sm font-normal text-mid">{day(r.run_date)}</span></span><Badge status={r.status} /></span>
                  <span className="mt-3 block"><FillBar booked={r.booked} capacity={r.capacity} /></span>{r.status === 'planned' && r.unready > 0 && <span className="mt-1 block text-xs font-semibold text-black">{r.unready} {r.unready === 1 ? 'proof' : 'proofs'} to finish</span>}</Link></li>))}
              </ul>)}
            <p className="mt-3"><Link href="/staff/runs" className={`${sbtn2} min-h-[44px]`}>All runs</Link></p>
          </section>
          <section aria-labelledby="desk-numbers"><h2 id="desk-numbers" className={h2}>Last 30 days</h2>
            <ul className="today-tiles" data-testid="desk-numbers">
              {d.numbers.map((n) => { const c = compare(n), Icon = c.dir === 'up' ? ArrowUpRight : c.dir === 'down' ? ArrowDownRight : ArrowRight; return (
                <li key={n.key}><Link href={n.url} className="today-tile"><span className="today-tile__label">{n.label}</span><span className="today-tile__value">{numberText(n, n.now)}</span><span className="today-tile__note flex items-start gap-1"><Icon aria-hidden className="mt-px size-3.5 shrink-0" />{c.text}</span></Link></li>) })}
            </ul>
          </section>
        </div>)}
    </>
  )
}
