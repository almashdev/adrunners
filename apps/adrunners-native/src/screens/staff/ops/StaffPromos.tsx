import { useCallback } from 'react';
import { View } from 'react-native';
import { Columns, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { ActButton, ActForm, Line, OpsPage, Panel } from './parts';
import { dollarsCents } from './util';

interface Promo { id: string; code: string; label: string; percent_bp: number | null; amount_cents: number | null; ends_at: string | null; max_uses: number | null; uses: number; first_run_only: boolean; active: boolean; source: string; for: string | null; created_at: string }

/** /staff/promos: every role reads the codes; an Admin makes codes and switches them off. */
export function StaffPromos({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Promo[]>('promos'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Promo codes" topics={['settings']} load={load}
      sub="Codes advertisers add to a request or to a quote before paying. Discounts apply to the slot price, never to HST, and stop at the cap in Settings.">
      {(rows, reload, me) => (
        <Columns gap={space.m}>
          <Panel title="Codes">
            {rows.length === 0 ? <P quiet>No codes yet.</P> : rows.map((c) => (
              <View key={c.id} style={{ gap: space.xs }}>
                <Line sub={`${c.percent_bp ? `${c.percent_bp / 100} percent off` : `${dollarsCents(c.amount_cents)} off`}${c.first_run_only ? ', first run only' : ''}, used ${c.uses}${c.max_uses ? ` of ${c.max_uses}` : ''}${c.ends_at ? `, ends ${when(c.ends_at)}` : ''}${c.source === 'game' ? `, won in the game${c.for ? ` by ${c.for}` : ''}` : ''}${c.active ? '' : ', switched off'}`}>{`${c.code} ${c.label}`}</Line>
                {me.role === 'admin' && c.active ? <ActButton label="Switch off" name="promo_save" p={{ id: c.id, active: 'false' }} confirm={`Switch off ${c.code}.`} onDone={reload} /> : null}
              </View>))}
          </Panel>
          {me.role === 'admin' ? (
            <Panel title="New code">
              <ActForm title="Make the code" action="promo_save" onDone={reload}
                fields={[{ name: 'code', label: 'Code', required: true, max: 24, hint: 'SPRING10' }, { name: 'label', label: 'What it gives', required: true, max: 120, hint: '10 percent off a spring run' },
                  { name: 'percent', label: 'Percent off', kind: 'number' }, { name: 'amount', label: 'Or dollars off', kind: 'money' }, { name: 'ends', label: 'Last day', kind: 'date' }, { name: 'max_uses', label: 'Most uses', kind: 'number' },
                  { name: 'first_run_only', label: 'First run only', kind: 'switch' }]} />
            </Panel>) : null}
        </Columns>)}
    </OpsPage>
  );
}
