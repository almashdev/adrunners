import { useCallback } from 'react';
import { View } from 'react-native';
import { P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import type { FieldSpec } from '../form';
import { FilePicks } from '../../../FilePicks';
import { staffApi } from '../session';
import { today } from '../../../dates';
import { day } from '../words';
import { FILES } from './api';
import { ActButton, ActForm, Facts, FileButton, Line, OpsPage, Panel } from './parts';
import { dollarsCents, mapProblem, opts } from './util';

interface Row { id: string; number: string; supplier: string; account: string; note: string | null; amount_cents: number; tax_cents: number; spent_on: string; monthly: boolean; paid_by: string | null; pay_back: boolean; back_on: string | null; back_method: string | null; back_reference: string | null; receipt: string | null; void_reason: string | null }
interface View0 { month_cents: number; back_cents: number; no_receipt: number; accounts: Array<{ code: string; name: string }>; people: Array<{ id: string; name: string }>; rows: Row[]
  plans: Array<{ id: string; supplier: string; account: string; amount_cents: number; paid_by: string | null; pay_back: boolean; next_on: string }> }
const WAY: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', cash: 'Cash', payroll: 'With their pay', other: 'Another way' };
const BACK: FieldSpec[] = [{ name: 'method', label: 'How', kind: 'select', options: opts(WAY), required: true }, { name: 'reference', label: 'Reference', max: 120 }, { name: 'paid_on', label: 'Sent on', kind: 'date' }];

/** /staff/expenses: a cost or a subscription with its receipt, who paid and whether they get it back. Nothing here moves money. */
export function StaffExpenses({ path }: RouteProps) {
  const on = new URLSearchParams(path.split('?')[1] ?? '').get('on');
  const load = useCallback(() => staffApi.read<View0>('expenses'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Expenses" topics={['money']} load={load} sub="Software, fuel, supplies: each cost once, with its receipt.">
      {(v, reload, me) => (
        <View style={{ gap: space.m }}>
          <Panel><Facts rows={[['This month', dollarsCents(v.month_cents)], ['To pay back to our team', dollarsCents(v.back_cents)], ['Waiting for a receipt', String(v.no_receipt)]]} />
            <ActForm title="Record an expense" action="expense_add" send="Record it" initial={{ spent_on: today() }} onDone={reload} fields={[
              { name: 'supplier', label: 'Who was paid', required: true, max: 120 }, { name: 'account', label: 'What it was for', kind: 'select', required: true, options: v.accounts.map((a) => ({ value: a.code, label: a.name })) },
              { name: 'amount', label: 'Amount with HST, in Canadian dollars', kind: 'money', required: true }, { name: 'tax', label: 'HST in it (0 when there is none)', kind: 'money', required: true }, { name: 'spent_on', label: 'Paid on', kind: 'date', required: true },
              { name: 'paid_by', label: 'Who paid', kind: 'select', options: [{ value: '', label: 'The company' }, ...v.people.map((p) => ({ value: p.id, label: p.name }))] }, { name: 'note', label: 'Note', max: 300 }, { name: 'pay_back', label: 'Pay this person back', kind: 'switch' },
              { name: 'monthly', label: 'It is a subscription: record it each month on this day', kind: 'switch' }, { name: 'anyway', label: 'Record it anyway, when the same amount is on record for this day', kind: 'switch' }]} />
          </Panel>
          {v.plans.length ? <Panel title="Subscriptions">{v.plans.map((w) => <View key={w.id} style={{ gap: space.xs }}><Line sub={`${w.account}. ${w.paid_by ? `Paid by ${w.paid_by}${w.pay_back ? ', paid back each time' : ''}` : 'Paid by the company'}. Next on ${day(w.next_on)}.`}>{`${w.supplier}: ${dollarsCents(w.amount_cents)} a month`}</Line>
            <ActButton label="It ended" name="expense_plan_end" p={{ id: w.id }} confirm="No more charges are recorded from tomorrow. The ones on record stay." onDone={reload} /></View>)}</Panel> : null}
          {v.rows.length === 0 ? <P quiet>No expenses yet. Each one shows here with its receipt.</P> : [...v.rows].sort((a, b) => Number(b.id === on) - Number(a.id === on)).map((e) => (
            <Panel key={e.id} title={`${e.supplier}: ${dollarsCents(e.amount_cents)}`}>
              <P quiet>{`${e.number}, ${day(e.spent_on)}. ${e.account}${e.monthly ? ', each month' : ''}. ${e.paid_by ? `Paid by ${e.paid_by}` : 'Paid by the company'}. ${dollarsCents(e.tax_cents)} of it is HST.${e.note ? ` ${e.note}` : ''}`}</P>
              {e.void_reason ? <P>{`Taken back: ${e.void_reason}`}</P> : <>
                {e.back_on ? <P>{`Paid back on ${day(e.back_on)}, ${WAY[e.back_method ?? ''] ?? 'another way'}${e.back_reference ? `, ${e.back_reference}` : ''}.`}</P> : e.pay_back ? <P>{`To pay back to ${e.paid_by}.${me.role === 'admin' ? '' : ' An Admin has a To do for it.'}`}</P> : null}
                {e.receipt ? <FileButton label="Open the receipt" path={FILES.receipt(e.id)} filename={`receipt-${e.number}.${e.receipt}`} /> : <P quiet>Add the receipt: PNG, JPEG or PDF.</P>}
                {e.back_on ? null : <FilePicks group={`receipt:${e.id}`} sender="receipt" args={{ id: e.id }} mb={15} most={1} check={mapProblem} done="Receipt saved." onDone={reload} />}
                {me.role === 'admin' && e.pay_back && !e.back_on ? <ActForm title="Record it as paid back" action="expense_paid_back" extra={{ id: e.id }} initial={{ method: 'etransfer', paid_on: today() }} fields={BACK} onDone={reload} open={e.id === on} /> : null}
                {e.back_on ? null : <ActForm title="Take this expense back" action="expense_void" extra={{ id: e.id }} fields={[{ name: 'reason', label: 'Why (the books take it out again)', required: true, max: 300 }]} onDone={reload} />}
              </>}
            </Panel>))}
        </View>)}
    </OpsPage>
  );
}
