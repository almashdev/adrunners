import { useCallback } from 'react';
import { View } from 'react-native';
import { P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { FILES } from './api';
import { ActButton, Disclose, Facts, FileButton, Line, OpsPage, Panel } from './parts';
import { dollarsCents } from './util';

/** A statement as the server sends it to staff, with its words (0202). */
interface Row { id: string; name: string; month: string; has_email: boolean; status: string; closing_cents: number; approved_at: string | null; approved_by_name: string | null; sent_at: string | null; title: string; state: string; totals: Array<[string, string]>; rows: Array<[string, string]> }
const sum = (c: number) => (c < 0 ? `-${dollarsCents(-c)}` : dollarsCents(c));

/** /staff/statements: the monthly statements of the distributors. Finance or an Admin approves each one, then it is emailed. */
export function StaffStatements({ path }: RouteProps) {
  const on = new URLSearchParams(path.split('?')[1] ?? '').get('on');
  const load = useCallback(() => staffApi.read<{ drafts: number; rows: Row[] }>('statements'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Statements" topics={['money']} load={load} sub="One for each distributor and month. Each drop, tip and payment stands on one statement only. Check it, then approve it: that emails the distributor their private page with the PDF.">
      {(v, reload) => (
        <View style={{ gap: space.m }}>
          {v.rows.length === 0 ? <P quiet>The first statements appear here on the first day of a month with drops, tips or payments before it.</P> : [...v.rows].sort((a, b) => Number(b.id === on) - Number(a.id === on)).map((s) => (
            <Panel key={s.id} title={s.title}>
              <Line sub={s.state}>{sum(s.closing_cents)}</Line>
              <Disclose title="What it says" open={s.id === on}><Facts rows={s.totals} />{s.rows.map(([what, sub], i) => <Line key={i} sub={sub}>{what}</Line>)}<FileButton label="Open the PDF" path={FILES.statement(s.id)} filename={`statement-${s.month.slice(0, 7)}.pdf`} /></Disclose>
              {s.status === 'draft' ? <>{s.has_email ? null : <P quiet>There is no email address for this distributor. Give them the PDF yourself.</P>}<ActButton kind="primary" label={s.has_email ? 'Approve and send' : 'Approve'} name="statement_approve" p={{ id: s.id, closing_cents: String(s.closing_cents) }} confirm={s.has_email ? 'The distributor gets an email with their private page and the PDF.' : 'You give the distributor the PDF yourself.'} onDone={reload} /></>
                : <P quiet>{`Approved on ${day(s.approved_at)}${s.approved_by_name ? ` by ${s.approved_by_name}` : ''}${s.sent_at ? ' and emailed.' : '. Give them the PDF yourself.'}`}</P>}
            </Panel>))}
        </View>)}
    </OpsPage>
  );
}
