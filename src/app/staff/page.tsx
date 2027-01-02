import Link from 'next/link'
import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleAlert, ListChecks, Truck } from 'lucide-react'
import { TodayHero, type TodayAction } from '@almash/kit/ui/today'
import '@almash/kit/ui/today.css'
import { age, compare, KIND_PAGE, LATE, numberText, type Desk } from '@/features/staff/desk-view'
import { Live } from '@/features/staff/Live'
import { sbtn2 } from '@/features/staff/styles'
import { Badge, day, Empty, FillBar, TILE_GRID } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

const h2 = 'scroll-mt-20 mb-3 font-display text-lg font-bold text-black'
const link = 'font-semibold text-brand-dark underline underline-offset-2'
// the pages each role opens most (the menu in features/staff/nav.ts says who may open what)
const ACTIONS: Record<string, TodayAction[]> = {
  admin: [{ label: 'Slot requests', href: '/staff/bookings' }, { label: 'Runs', href: '/staff/runs' }, { label: 'Inbox', href: '/staff/inbox' }],
  sales: [{ label: 'Slot requests', href: '/staff/bookings' }, { label: 'Leads', href: '/staff/leads' }, { label: 'Inbox', href: '/staff/inbox' }],
  ops: [{ label: 'Runs', href: '/staff/runs' }, { label: 'Routes', href: '/staff/routes' }, { label: 'Print orders', href: '/staff/print' }],
  finance: [{ label: 'Reconciliation', href: '/staff/reconciliation' }, { label: 'Bills to pay', href: '/staff/bills' }, { label: 'Approvals', href: '/staff/approvals' }]
}

// The desk of each role (0096): what is late, what to do next, the coming runs, then the numbers of the last 30 days.
export default async function StaffHome() {
  const staff = await requireStaff('/staff')
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const d = await door<Desk>(staff, 'staff_read', 'desk').catch(() => null)
  const week = d?.runs.some((r) => r.this_week)
  const late = d?.late ?? [], waiting = d ? d.next.reduce((t, x) => t + 1 + x.more, 0) : 0, now = new Date()
  const at = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', ...o }).format(now), hour = Number(at({ hour: 'numeric', hourCycle: 'h23' }))
  return (
    <>
      <Live topics={['bookings', 'leads', 'todos', 'runs', 'money', 'alerts', 'chat', 'phone']} />
      <TodayHero link={Link} eyebrow={at({ weekday: 'long', month: 'long', day: 'numeric' })} title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`}
        lead={!d ? 'Your list did not load this time. The page tries again in a moment.'
          : waiting ? `${waiting} ${waiting === 1 ? 'thing needs' : 'things need'} you, most urgent first.${late.length ? ' Late or not paid is in red.' : ''}`
            : late.length ? 'Late or not paid is in red. Nothing else is waiting.' : 'All clear. Nothing is waiting for you.'}
        actions={ACTIONS[staff.role] ?? []}
        tiles={d ? [
          ...late.map((x) => ({ label: LATE[x.key]![0], value: x.n, href: LATE[x.key]![1], urgent: true, note: x.cents === null ? undefined : dollarsCents(x.cents) })),
          { label: 'To do next', value: waiting, href: '#desk-next', icon: <ListChecks /> },
          // six tiles make one line on a computer: with all five late lists showing, the runs stay in their own section below
          ...(late.length < 5 ? [{ label: week ? 'Runs this week' : 'Next runs', value: d.runs.slice(0, week ? 8 : 4).length, href: '/staff/runs', icon: <Truck /> }] : [])
        ] : []} />
      {d && (
        <div className="space-y-8">
          <section aria-labelledby="desk-next"><h2 id="desk-next" className={h2}>Do this next</h2>
            {d.next.length === 0 ? <Empty>Nothing is waiting for you. Good time to look at the <Link href="/staff/runs" className={link}>runs</Link> with open slots.</Empty> : (
              <div className="rounded-xl border border-border bg-white px-4"><ol className="today-rows" data-testid="desk-next">
                {d.next.map((x) => { const waited = age(x.at), page = KIND_PAGE[x.kind]; return (
                  <li key={`${x.url}-${x.title}`} className="today-row">
                    <div className="today-row__main min-h-[44px]">
                      <Link href={x.url} className="today-row__open text-black">{x.late && <CircleAlert aria-hidden className="mr-1.5 inline size-4 align-[-2px] text-red-700" />}{x.title}</Link>
                      <p className="line-clamp-2 text-sm text-mid">{[x.due ? `${x.late ? 'Was due' : 'By'} ${day(x.due)}` : waited ? `Waiting ${waited}` : null, x.detail].filter(Boolean).join('. ')}</p>
                    </div>
                    {x.more > 0 && page && <div className="today-row__acts"><Link href={page[1]} className={sbtn2}>{x.more} more like this in {page[0]}</Link></div>}
                  </li>) })}
              </ol></div>)}
          </section>
          <section aria-labelledby="desk-runs"><h2 id="desk-runs" className={h2}>{week ? "This week's runs" : 'Next runs'}</h2>
            {d.runs.length === 0 ? <Empty>No runs are planned yet. They are planned each night, or add one under <Link href="/staff/runs" className={link}>Runs</Link>.</Empty> : (
              <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] xl:grid-cols-4">
                {d.runs.slice(0, week ? 8 : 4).map((r) => (<li key={r.id}><Link href={`/staff/runs/${r.id}`} className="block h-full rounded-xl border border-border bg-white p-4 hover:border-mid"><span className="flex items-start justify-between gap-2"><span className="font-semibold text-black">{r.area}<span className="block text-sm font-normal text-mid">{day(r.run_date)}</span></span><Badge status={r.status} /></span>
                  <span className="mt-3 block"><FillBar booked={r.booked} capacity={r.capacity} /></span>{r.status === 'planned' && r.unready > 0 && <span className="mt-1 block text-xs font-semibold text-black">{r.unready} {r.unready === 1 ? 'proof' : 'proofs'} to finish</span>}</Link></li>))}
              </ul>)}
            <p className="mt-3"><Link href="/staff/runs" className={sbtn2}>All runs</Link></p>
          </section>
          <section aria-labelledby="desk-numbers"><h2 id="desk-numbers" className={h2}>Last 30 days</h2>
            <ul className={TILE_GRID} data-testid="desk-numbers">
              {d.numbers.map((n) => { const c = compare(n), Icon = c.dir === 'up' ? ArrowUpRight : c.dir === 'down' ? ArrowDownRight : ArrowRight; return (
                <li key={n.key}><Link href={n.url} className="block h-full rounded-xl border border-border bg-white p-2.5 hover:border-mid sm:p-4"><span className="block text-xs text-mid sm:text-sm">{n.label}</span><span className="block break-words font-display text-base sm:text-2xl font-extrabold text-black">{numberText(n, n.now)}</span><span className="mt-1 flex items-start gap-1 text-xs text-mid"><Icon aria-hidden className="mt-px size-3.5 shrink-0" />{c.text}</span></Link></li>) })}
            </ul>
          </section>
        </div>)}
    </>
  )
}
