import Link from 'next/link'
import type { StaffRoute } from '@/features/routes/model'
import { RouteState } from '@/features/routes/Staff'
import { door, requireStaff } from '@/server/staff'
import { Empty } from './ui'
import { sbtn2 } from '@/features/staff/styles'

/** The delivery routes of one run, on the run page. Operations and Admins add and check them under Routes. */
export async function RunRoutesSlot({ runId }: { runId: string }) {
  const staff = await requireStaff('/staff/runs')
  const link = 'font-semibold text-brand-dark underline underline-offset-2'
  if (staff.role !== 'admin' && staff.role !== 'ops') return <Empty>Routes are for Operations and Admins.</Empty>
  const { routes } = await door<{ routes: StaffRoute[] }>(staff, 'ops_read', 'routes', { run: runId })
  return (
    <div data-testid="run-routes">
      {routes.length === 0 ? <Empty>No routes are planned for this run yet. <Link href={`/staff/routes?run=${runId}`} className={link}>Add the first route</Link></Empty> : (
        <>
          <ul className="divide-y divide-border rounded-xl border border-border bg-white">{routes.map((r) => (
            <li key={r.id}><Link href={`/staff/routes/${r.id}`} className="flex min-h-[56px] flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-cream">
              <span><span className="font-semibold text-black">{r.name}</span><span className="block text-mid">{r.distributor ?? 'Nobody yet'}, {(r.doors_done ?? r.doors_planned).toLocaleString('en-CA')} doors{r.doors_done ? '' : ' planned'}</span></span><RouteState r={r} /></Link></li>))}</ul>
          <p className="mt-3"><Link href={`/staff/routes?run=${runId}`} className={sbtn2}>Add or change routes</Link></p>
        </>)}
    </div>
  )
}
