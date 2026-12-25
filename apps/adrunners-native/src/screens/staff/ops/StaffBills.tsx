import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Empty, H2, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, statusWord } from '../words';
import { ActForm, Disclose, Facts, OpsPage, Panel } from './parts';
import { dollarsCents, opts, PAYOUT_METHOD } from './util';

interface Bill { id: string; order_id: string; number: string; supplier: string; amount_cents: number; tax_cents: number; due_on: string; status: string; reference: string | null; paid_on: string | null; overdue: boolean }

/** /staff/bills: agreed print orders. An Admin pays from the bank and records it; the app never sends money. */
export function StaffBills({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<{ to_pay_cents: number; rows: Bill[] }>('supplier_bills'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Bills to pay" sub="Agreed print orders. An Admin pays from the bank and records it here: this app never sends the money." topics={['money']} load={load}>
      {(d, reload, me) => {
        const open = d.rows.filter((b) => b.status === 'to_pay'), past = d.rows.filter((b) => b.status !== 'to_pay');
        return (
          <View style={{ gap: space.m }}>
            {open.length === 0 ? <><Empty title="Nothing to pay" body="A bill shows here when Operations agrees a print order." /><Button kind="quiet" title="Print orders" onPress={() => go('/staff/print')} /></> : <H2>{`${dollarsCents(d.to_pay_cents)} to pay, with HST`}</H2>}
            {open.map((b) => (
              <Panel key={b.id} title={b.supplier}>
                <Facts rows={[['To pay', dollarsCents(b.amount_cents + b.tax_cents)], ['Before HST', dollarsCents(b.amount_cents)], ['HST', dollarsCents(b.tax_cents)], ['Due', `${day(b.due_on)}${b.overdue ? ', overdue' : ''}`]]} />
                <Button kind="quiet" title={`Open ${b.number}`} onPress={() => go(`/staff/print/${b.order_id}`)} />
                {me.role === 'admin' ? <ActForm title="Record it as paid" action="supplier_bill_paid" send="Record as paid" extra={{ id: b.id }} initial={{ method: 'etransfer' }} onDone={reload}
                  fields={[{ name: 'method', label: 'How', kind: 'select', required: true, options: opts(PAYOUT_METHOD) }, { name: 'reference', label: 'Reference', max: 120 }, { name: 'paid_on', label: 'Paid on (empty: today)', kind: 'date' }]} /> : <P quiet>An Admin pays it. It is on their To do list.</P>}
              </Panel>))}
            {past.length ? <Disclose title={`Closed bills (${past.length})`}>{past.map((b) => <Panel key={b.id} title={`${b.supplier}, ${b.number}`}><Facts rows={[['Amount', dollarsCents(b.amount_cents + b.tax_cents)], ['Status', statusWord(b.status)], ['Paid on', day(b.paid_on)], ['Reference', b.reference]]} /></Panel>)}</Disclose> : null}
          </View>);
      }}
    </OpsPage>
  );
}
