import { useCallback, useEffect, useState } from 'react';
import { go } from '../../../nav';
import { Button, Failed, P, Row, Skeleton } from '../../../ui';
import { staffApi } from '../session';
import { Panel } from './parts';
import { dueLine, type StaffRouteRow } from './routes';

/** The delivery routes of one run, on the run page (site twin: src/features/staff/RunRoutesSlot.tsx). */
export function RunRoutesSlot({ runId, role }: { runId: string; role: string }) {
  const may = role === 'admin' || role === 'ops';
  const [rows, setRows] = useState<StaffRouteRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await staffApi.read<{ routes: StaffRouteRow[] }>('routes', { run: runId }); if (r.ok) { setRows(r.data.routes); setErr(null); } else setErr(r.error); }, [runId]);
  useEffect(() => { if (may) Promise.resolve().then(load); }, [load, may]);
  if (!may) return <Panel title="Delivery routes"><P quiet>Routes are for Operations and Admins.</P></Panel>;
  return (
    <Panel title="Delivery routes">
      {err ? <Failed text={err} onRetry={load} /> : rows === null ? <Skeleton rows={2} /> : rows.length === 0 ? <P quiet>No routes are planned for this run yet.</P>
        : rows.map((r, i) => <Row key={r.id} title={r.name} detail={`${r.distributor ?? 'Nobody yet'}. ${(r.doors_done ?? r.doors_planned).toLocaleString('en-CA')} doors${r.doors_done ? '' : ' planned'}. ${dueLine(r)}`} onPress={() => go(`/staff/routes/${r.id}`)} last={i === rows.length - 1} />)}
      <Button kind="quiet" title="Add or change routes" onPress={() => go(`/staff/routes?run=${runId}`)} />
    </Panel>
  );
}
