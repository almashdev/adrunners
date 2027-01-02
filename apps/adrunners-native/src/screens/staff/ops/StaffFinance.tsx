import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { monthName } from './util';
import { Button, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { Facts, OpsPage, Panel } from './parts';
import { dollarsCents } from './util';

interface Sums { in_cents: number; print_cents: number | null; drops_cents: number | null; referral_cents: number; margin_cents: number }
interface View0 { on: boolean; no_run_cents: number; months: Array<Sums & { month: string; other_cents: number; left_cents: number }>; runs: Array<Sums & { id: string; run_date: string; area: string }> }
const sum = (c: number) => (c < 0 ? `-${dollarsCents(-c)}` : dollarsCents(c));
const part = (s: Sums) => (s.in_cents > 0 ? `${sum(s.margin_cents)} (${Math.round((s.margin_cents * 100) / s.in_cents)}%)` : sum(s.margin_cents));
const rows = (s: Sums, none: string): Array<[string, string]> => [['Money in', sum(s.in_cents)], ['Printing', s.print_cents === null ? none : sum(s.print_cents)], ['Distributors', s.drops_cents === null ? none : sum(s.drops_cents)], ['Referral fees', sum(s.referral_cents)], ['Margin', part(s)]];

/** /staff/finance: money in, cost and margin per month and per run, from the books. */
export function StaffFinance({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<View0>('finance_overview'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Money in and margin" topics={['money']} load={load} sub="From the books, without HST and without tips. A referral fee counts when it is paid.">
      {(v) => (
        <View style={{ gap: space.m }}>
          {!v.on ? <P quiet>The books are off. An Admin turns them on under Settings.</P> : v.months.length === 0 ? <P quiet>The first payment shows here within a minute.</P> : null}
          {v.months.map((m) => <Panel key={m.month} title={monthName(m.month)}><Facts rows={[...rows(m, '$0.00'), ['Other costs', sum(m.other_cents)], ['Left', sum(m.left_cents)]]} /></Panel>)}
          {v.runs.map((r) => <Panel key={r.id} title={`${r.area}, ${day(r.run_date)}`}><Facts rows={rows(r, 'Not in yet')} /><Button kind="quiet" title="Open the run" onPress={() => go(`/staff/runs/${r.id}`)} /></Panel>)}
          {v.no_run_cents !== 0 ? <P quiet>{`${sum(v.no_run_cents)} of the last 12 months belongs to no run: a slot with no run yet, or an entry made by hand.`}</P> : null}
        </View>)}
    </OpsPage>
  );
}
