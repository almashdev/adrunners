import Link from 'next/link'
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, CircleAlert } from 'lucide-react'
import { age, compare, KIND_PAGE, LATE, numberText, type Desk } from '@/features/staff/desk-view'
import { Live } from '@/features/staff/Live'
import { Badge, day, Empty, FillBar, TILE_GRID, Title } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

const h2 = 'mb-3 font-display text-lg font-bold text-black'
const link = 'font-semibold text-brand-dark underline underline-offset-2'

// The desk of each role (0096): what is late, what to do next, the coming runs, then the numbers of the last 30 days.
export default async function StaffHome() {
  const staff = await requireStaff('/staff')
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const d = await door<Desk>(staff, 'staff_read', 'desk').catch(() => null)
  const week = d?.runs.some((r) => r.this_week)
  return (
    <>
      <Live topics={['bookings', 'leads', 'todos', 'runs', 'money', 'alerts', 'chat', 'phone']} />
      <Title sub="What needs a person, most urgent first.">Overview</Title>
      {!d ? <p role="status" className="rounded-xl bg-brand-light px-4 py-3 text-sm text-black">Your list did not load this time. The page tries again in a moment.</p> : (
        <div className="space-y-8">
          {d.late.length > 0 && <section aria-labelledby="desk-late"><h2 id="desk-late" className={h2}>Late or not paid</h2>
            <ul className={TILE_GRID} data-testid="desk-late">
              {d.late.map((x) => <li key={x.key}><Link href={LATE[x.key]![1]} className="block h-full rounded-xl border border-border bg-white p-2.5 hover:border-mid sm:p-4"><span className="block text-xs text-mid sm:text-sm">{LATE[x.key]![0]}</span><span className="block font-display text-base font-extrabold text-red-700 sm:text-2xl">{x.n}</span>{x.cents !== null && <span className="mt-1 block text-xs text-mid">{dollarsCents(x.cents)}</span>}</Link></li>)}
            </ul></section>}
          <section aria-labelledby="desk-next"><h2 id="desk-next" className={h2}>Do this next</h2>
            {d.next.length === 0 ? <Empty>Nothing is waiting for you. Good time to look at the <Link href="/staff/runs" className={link}>runs</Link> with open slots.</Empty> : (
              <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white" data-testid="desk-next">
                {d.next.map((x) => { const waited = age(x.at), page = KIND_PAGE[x.kind]; return (
                  <li key={`${x.url}-${x.title}`}>
                    <Link href={x.url} className="flex min-h-[56px] items-center gap-3 px-4 py-2.5 hover:bg-cream">
                      {x.late && <CircleAlert aria-hidden className="size-5 shrink-0 text-red-700" />}
                      <span className="min-w-0 flex-1"><span className="block font-semibold text-black">{x.title}</span><span className="line-clamp-2 text-sm text-mid">{[x.due ? `${x.late ? 'Was due' : 'By'} ${day(x.due)}` : waited ? `Waiting ${waited}` : null, x.detail].filter(Boolean).join('. ')}</span></span>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-mid" /></Link>
                    {x.more > 0 && page && <Link href={page[1]} className="block min-h-[44px] bg-cream px-4 py-3 text-sm font-semibold text-brand-dark underline underline-offset-2">{x.more} more like this in {page[0]}</Link>}
                  </li>) })}
              </ol>)}
          </section>
          <section aria-labelledby="desk-runs"><h2 id="desk-runs" className={h2}>{week ? "This week's runs" : 'Next runs'}</h2>
            {d.runs.length === 0 ? <Empty>No runs are planned yet. They are planned each night, or add one under <Link href="/staff/runs" className={link}>Runs</Link>.</Empty> : (
              <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] xl:grid-cols-4">
                {d.runs.slice(0, week ? 8 : 4).map((r) => (<li key={r.id}><Link href={`/staff/runs/${r.id}`} className="block h-full rounded-xl border border-border bg-white p-4 hover:border-mid"><span className="flex items-start justify-between gap-2"><span className="font-semibold text-black">{r.area}<span className="block text-sm font-normal text-mid">{day(r.run_date)}</span></span><Badge status={r.status} /></span>
                  <span className="mt-3 block"><FillBar booked={r.booked} capacity={r.capacity} /></span>{r.status === 'planned' && r.unready > 0 && <span className="mt-1 block text-xs font-semibold text-black">{r.unready} {r.unready === 1 ? 'proof' : 'proofs'} to finish</span>}</Link></li>))}
              </ul>)}
            <p className="mt-3 text-sm"><Link href="/staff/runs" className={`${link} inline-flex min-h-[44px] items-center`}>All runs</Link></p>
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
