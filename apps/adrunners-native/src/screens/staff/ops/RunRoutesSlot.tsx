import { P } from '../../../ui';
import { Panel } from './parts';

/** The place for a run's delivery routes on the run page (site twin: src/features/staff/RunRoutesSlot.tsx). The routes work
 *  fills this component; the run page only passes the run's id. */
export function RunRoutesSlot({ runId: _runId }: { runId: string }) {
  return <Panel title="Delivery routes"><P quiet>No routes are planned for this run yet.</P></Panel>;
}
