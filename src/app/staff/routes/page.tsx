import Link from 'next/link'
import { isShow, SHOW, shown, type Show, type StaffRoute } from '@/features/routes/model'
import { RouteFields, RouteState, dueStaff } from '@/features/routes/Staff'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { day, Empty, Records, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Data { today: string; routes: StaffRoute[]; distributors: Array<{ id: string; name: string; has_email: boolean }>; runs: Array<{ id: string; run_date: string; area: string; status: string; routes: number; doors: number }> }

// Routes (0086): Operations splits a run into routes, sees what is unassigned, due today, late or waiting for a review.
export default async function Routes({ searchParams }: { searchParams: Promise<{ show?: string; run?: string }> }) {
  const staff = await requireStaff('/staff/routes')
  const q = await searchParams
  if (staff.role !== 'admin' && staff.role !== 'ops') return <><Title>Routes</Title><Empty>Routes are for Operations and Admins.</Empty></>
  const run = /^[0-9a-f-]{36}$/.test(q.run ?? '') ? q.run! : ''
  const show: Show = isShow(q.show) ? q.show : 'open'
  const d = await door<Data>(staff, 'ops_read', 'routes', run ? { run } : {})
  const list = d.routes.filter((r) => (run && !q.show ? true : shown(r, show, d.today)))
  const one = d.runs.find((r) => r.id === run)
  const href = (s?: Show) => { const p = new URLSearchParams({ ...(run ? { run } : {}), ...(s ? { show: s } : {}) }).toString(); return `/staff/routes${p ? `?${p}` : ''}` }
  return (
    <>
      <Live topics={['runs']} />
      <Title sub={one ? <>{one.area}, {day(one.run_date)}: {one.routes} {one.routes === 1 ? 'route' : 'routes'}, {one.doors.toLocaleString('en-CA')} doors planned. <Link href="/staff/routes" className="font-semibold text-brand-dark underline underline-offset-2">See every run</Link></> : 'Split a run into routes, offer each to a distributor, then check the photos.'}>Routes</Title>
      <nav aria-label="Which routes" className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(SHOW) as Show[]).map((s) => { const n = d.routes.filter((r) => shown(r, s, d.today)).length, on = s === show && (!run || !!q.show); return (
          <Link key={s} href={href(s)} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${on ? 'border-brand-dark bg-brand-dark text-white' : 'border-border bg-white text-black'}`}>{SHOW[s]}<span className={`rounded-full px-2 text-xs ${on ? 'bg-white text-brand-dark' : s === 'late' && n ? 'bg-red-100 text-red-900' : 'bg-cream text-black'}`}>{n}</span></Link>) })}
      </nav>
      <details className="mb-6 rounded-xl border border-border bg-white p-4" open={!!run && list.length === 0}>
        <summary className="flex min-h-11 cursor-pointer items-center font-display text-lg font-bold text-black">Add a route</summary>
        {d.runs.filter((r) => r.status !== 'done').length === 0 ? <p className="text-sm text-mid">No open run in the coming 60 days.</p> : (
          <Act action="route_save" label="Add the route" className="mt-3 space-y-3" guide="route-add">
            <RouteFields runs={d.runs.filter((r) => r.status !== 'done').map((r) => ({ id: r.id, label: `${r.area}, ${day(r.run_date)}` }))} run={run} today={one && one.run_date >= d.today ? one.run_date : d.today} distributors={d.distributors} />
          </Act>)}
      </details>
      {list.length === 0 ? <Empty>No routes here.</Empty> : (
        <Records id="routes" className="grid gap-3 lg:grid-cols-2" testId="routes">{list.map((r) => (
          <li key={r.id}><Link href={`/staff/routes/${r.id}`} className="block rounded-xl border border-border bg-white p-4 hover:border-mid" data-testid="route-row">
            <span className="flex flex-wrap items-center justify-between gap-2"><span className="font-display text-lg font-bold text-black">{r.name}</span>{RouteState({ r })}</span>
            <span className="mt-1 block text-sm text-mid">{r.hood}, {r.area}. {(r.doors_done ?? r.doors_planned).toLocaleString('en-CA')} doors{r.doors_done ? '' : ' planned'}. {dueStaff(r)}</span>
            <span className="mt-1 block text-sm text-black">{r.distributor ?? 'Nobody yet'}{r.photos ? `, ${r.photos} photos` : ''}{r.problems ? `, ${r.problems} ${r.problems === 1 ? 'note' : 'notes'}` : ''}</span></Link></li>))}
        </Records>)}
    </>
  )
}
