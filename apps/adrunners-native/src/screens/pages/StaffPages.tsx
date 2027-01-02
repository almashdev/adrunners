import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../nav';
import { Button, P } from '../../ui';
import { space } from '../../theme';
import type { RouteProps } from '../registry';
import { ActButton, ActForm, Facts, OpsPage, Panel, Rows, StaffBadge } from '../staff/ops/parts';
import { dollarsCents } from '../staff/ops/util';
import { staffApi } from '../staff/session';
import { day } from '../staff/words';
import { planLine, type PageRow, type PagesList } from './model';

function Person({ r, reload }: { r: PageRow; reload: () => void }) {
  const why = r.taken_down ? r.reason : r.live ? null : !r.handle ? 'No page yet' : !r.sales || !r.active ? 'Hidden: not in Sales now' : 'Not published';
  return (
    <Panel title={r.name}>
      <View style={{ flexDirection: 'row' }}><StaffBadge status={r.taken_down ? 'taken_down' : r.live ? 'active' : 'draft'} /></View>
      {why ? <P quiet>{why}</P> : null}
      <Facts rows={[['Address', r.handle ? `/p/${r.handle}` : null], ['Domain', r.domain ? `${r.domain} (${r.domain_live ? 'on' : 'off'})` : null], ['Plan', planLine(r, day)]]} />
      {r.live ? <Button kind="quiet" title="Open the page" onPress={() => go(`/p/${r.handle}`)} /> : null}
      {r.taken_down ? <ActButton label="Allow it again" name="page_takedown" p={{ id: r.id, on: 'false' }} onDone={reload} /> : r.handle ? (
        <ActForm title="Take down" send="Take the page down" action="page_takedown" extra={{ id: r.id, on: 'true' }} fields={[{ name: 'reason', label: 'Reason (they see it)', required: true, max: 300 }]} onDone={reload} />) : null}
      {r.source === 'granted' ? <ActButton label="End the included Pro" name="plan_grant_end" p={{ id: r.id }} confirm="Their page goes back to the Free plan now." onDone={reload} /> : r.active && r.sales ? (
        <ActForm title="Include Pro" send="Include Pro at no charge" action="plan_grant" extra={{ id: r.id }} fields={[{ name: 'until', label: 'Last day (empty: no end)', kind: 'date' }, { name: 'note', label: 'Note for Admins', max: 300 }]} onDone={reload} />) : null}
      {r.source === 'card' ? <P quiet>If you include Pro, their paid plan stops now. A month already paid is not sent back.</P> : null}
    </Panel>
  );
}

/** /staff/staff-pages: every sales person's page and plan, for Admin. */
export function StaffPages({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<PagesList>('staff_pages'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Staff pages" topics={['pages', 'plans']} load={load}>
      {(d, reload) => { const s = d.settings, plan = (k: string) => s.plans.find((p) => p.key === k); return (
        <View style={{ gap: space.m }}>
          <P quiet>{`${d.rows.filter((r) => r.live).length} live. Plans paid by card: ${dollarsCents(d.mrr_cents)} a month.`}</P>
          <Rows rows={d.rows} empty="Nobody has the Sales role yet." render={(r) => <Person r={r} reload={reload} />} />
          <Panel title="Settings">
            <P quiet>A new price is for new plans. A running plan keeps the price it was bought at.</P>
            <ActForm title="Change the settings" send="Save the settings" action="page_settings"
              initial={{ pages_on: String(s.page.on), plans_on: String(s.on), price: String((plan('pro')?.price_cents ?? 0) / 100), items: String(plan('free')?.limits.items ?? 10), ref_days: String(s.page.ref_days), reserved: s.page.reserved.join(', '), blocked_words: s.page.blocked_words.join(', ') }}
              fields={[{ name: 'pages_on', label: 'Staff pages are on', kind: 'switch' }, { name: 'plans_on', label: 'Pro is on sale', kind: 'switch' }, { name: 'price', label: 'Pro, dollars a month, HST in it', kind: 'money', required: true }, { name: 'items', label: 'Areas and runs on a free page', kind: 'number', required: true },
                { name: 'ref_days', label: 'Days a visit counts for a booking', kind: 'number', required: true }, { name: 'reserved', label: 'Page addresses nobody may use', kind: 'textarea' }, { name: 'blocked_words', label: 'Words nobody may use', kind: 'textarea' }]} onDone={reload} />
          </Panel>
        </View>); }}
    </OpsPage>
  );
}
