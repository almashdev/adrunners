import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Empty, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, statusWord } from '../words';
import { Disclose, Facts, OpsPage, Panel, Rows } from './parts';
import { dollarsCents } from './util';

interface Order { id: string; number: string; status: string; area: string; run_date: string; supplier: string; due_on: string; total: number; cost_cents: number | null; agreed: boolean; late: boolean; closed: boolean }

const Card = ({ o }: { o: Order }) => (
  <Panel title={o.number}>
    <Facts rows={[['Run', `${o.area}, ${day(o.run_date)}`], ['Printer', o.supplier], ['Pieces', o.total.toLocaleString('en-CA')], ['Due', `${day(o.due_on)}${o.late ? ', late' : ''}`], ['Cost', o.cost_cents ? `${dollarsCents(o.cost_cents)}${o.agreed ? '' : ', to agree'}` : null], ['Status', statusWord(o.status)]]} />
    <Button kind="quiet" title="Open the order" onPress={() => go(`/staff/print/${o.id}`)} />
  </Panel>);

/** /staff/print: one order per run, open ones first. */
export function StaffPrintOrders({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Order[]>('print_orders'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Print orders" sub="One order per run, made from the approved proofs." topics={['runs']} load={load}>
      {(rows) => {
        const open = rows.filter((o) => !o.closed), closed = rows.filter((o) => o.closed);
        return (
          <View style={{ gap: space.m }}>
            {open.length === 0 ? <><Empty title="No open print order" body="Make one from a run, after you add your printer." /><Button title="Open the runs" onPress={() => go('/staff/runs')} /></> : <Rows rows={open} empty="" render={(o) => <Card o={o} />} />}
            <Button kind="quiet" title="Print partners" onPress={() => go('/staff/print/partners')} />
            {closed.length ? <Disclose title={`Closed orders (${closed.length})`}><P quiet>Received or cancelled.</P>{closed.map((o) => <Card key={o.id} o={o} />)}</Disclose> : null}
          </View>);
      }}
    </OpsPage>
  );
}
