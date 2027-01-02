import { useCallback } from 'react';
import { View } from 'react-native';
import { isoDay } from '@almash/kit/time';
import { go } from '../../../nav';
import { Columns, P, Row } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { Disclose, OpsPage, Panel } from './parts';
import { InvoiceBadge, InvoiceForm, type Person } from './SideParts';
import { dollarsCents } from './util';

interface View0 { tax_rate_bp: number; owed_cents: number; people: Person[]; rows: Array<{ id: string; number: string; bill_to: string; status: string; late: boolean; total_cents: number; owed_cents: number; due_on: string | null }> }

/** /staff/invoices: bill any person or company, with a private page to pay it. Finance and Admin. */
export function StaffInvoices({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<View0>('invoices'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Invoices" sub="Bill any person or company, with a private page to pay it." topics={['money']} load={load}
      head={(v) => ({ tiles: v.rows.length ? [{ label: 'Open', value: dollarsCents(v.owed_cents) }, { label: 'Overdue', value: v.rows.filter((i) => i.late).length, urgent: true }, { label: 'Drafts', value: v.rows.filter((i) => i.status === 'draft').length }] : [] })}>
      {(v, reload) => (
        <Columns gap={space.m}>
          <Disclose title="New invoice" open={v.rows.length === 0}><InvoiceForm people={v.people} rate={v.tax_rate_bp} due={isoDay(new Date(Date.now() + 14 * 86_400_000).toISOString())} onDone={reload} /></Disclose>
          <Panel title="All invoices">
            {v.rows.length === 0 ? <P quiet>No invoices yet.</P> : <View>{v.rows.map((i, n) => <Row key={i.id} last={n === v.rows.length - 1} title={i.bill_to} badge={<InvoiceBadge late={i.late} status={i.status} />} onPress={() => go(`/staff/invoices/${i.id}`)}
              detail={`${i.number}, ${i.owed_cents && i.owed_cents < i.total_cents ? `${dollarsCents(i.owed_cents)} left of ${dollarsCents(i.total_cents)}` : dollarsCents(i.total_cents)}${i.owed_cents ? `\nDue ${day(i.due_on)}` : ''}`} />)}</View>}
          </Panel>
        </Columns>)}
    </OpsPage>
  );
}
