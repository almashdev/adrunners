import Link from 'next/link'
import { Empty } from './ui'

/** The delivery routes of one run. This is the one place on the run page where routes show: the routes feature replaces the
 *  body of this component and keeps its name and its `runId`. It reads nothing by itself. */
export function RunRoutesSlot({ runId }: { runId: string }) {
  return <div data-testid="run-routes" data-run={runId}><Empty>No routes are planned for this run yet. Drops and doors are under <Link href="/staff/distributors" className="font-semibold text-brand-dark underline underline-offset-2">Distributors</Link>.</Empty></div>
}
