import { useCallback } from 'react';
import { isoDay } from '@almash/kit/time';
import { go } from '../../../nav';
import { Columns, P, Row } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, statusWord } from '../words';
import { Disclose, OpsPage, Panel } from './parts';
import { InvoiceForm, type Person } from './SideParts';
import { dollarsCents } from './util';

interface View0 { tax_rate_bp: number; owed_cents: number; people: Person[]; rows: Array<{ id: string; number: string; bill_to: string; status: string; late: boolean; total_cents: number; owed_cents: number; due_on: string | null }> }

/** /staff/invoices: bill any person or company, with a private page to pay it. Finance and Admin. */
export function StaffInvoices({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<View0>('invoices'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Invoices" sub="Bill any person or company, with a private page to pay it." topics={['money']} load={load}>
      {(v, reload) => (
        <Columns gap={space.m}>
          <Disclose title="New invoice" open={v.rows.length === 0}><InvoiceForm people={v.people} rate={v.tax_rate_bp} due={isoDay(new Date(Date.now() + 14 * 86_400_000).toISOString())} onDone={reload} /></Disclose>
          <Panel title={v.owed_cents ? `${dollarsCents(v.owed_cents)} is open` : 'Nothing is open'}>
            {v.rows.length === 0 ? <P quiet>No invoices yet.</P> : v.rows.map((i) => <Row key={i.id} title={`${i.number}, ${i.bill_to}`} detail={`${dollarsCents(i.total_cents)}, ${i.late ? 'overdue' : statusWord(i.status).toLowerCase()}${i.owed_cents ? `, ${dollarsCents(i.owed_cents)} open, due ${day(i.due_on)}` : ''}`} onPress={() => go(`/staff/invoices/${i.id}`)} />)}
          </Panel>
        </Columns>)}
    </OpsPage>
  );
}
