import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../nav';
import { Button, Card, Empty, Enter, H1, H2, Note, P, Pressy, Row, Screen, Skeleton, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { RouteProps } from '../registry';
import type { Home, StaffMe } from './api';
import { useLive } from './live';
import { staffApi, staffSignOut } from './session';
import { StaffBadge } from './StaffBadge';
import { StaffGate } from './StaffGate';
import { menuHas } from './sales/sales';
import { day, when } from './words';

// The staff home (the site's /staff Overview): the same six tiles and next runs, then open To-dos, unread alerts and the
// numbers the Almash hub reads. Live as the site: bookings, leads, To-dos, runs (and alerts for the alert list).
const HUB: Array<[string, string]> = [['leads_new', 'New leads'], ['todos_open', 'Open To-dos'], ['alerts_open', 'Open alerts'], ['slot_requests_open', 'Slot requests to answer'], ['slots_sold', 'Slots sold'], ['runs_due', 'Runs in the next 7 days']];

function Overview({ me }: { me: StaffMe }) {
  const { c } = useTheme();
  const [h, setH] = useState<Home | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await staffApi.home(); if (r.ok) { setH(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useLive(['bookings', 'leads', 'todos', 'runs', 'alerts'], load);
  if (!h) return <Screen><H1>Overview</H1>{err ? <><Note kind="bad">{err}</Note><Button title="Try again" onPress={load} /></> : <Skeleton rows={6} />}</Screen>;
  const o = h.overview ?? { requests_open: 0, booked: 0, artwork_missing: 0, leads_new: 0, todos_open: 0, visitors_today: 0, visitors_live: 0, runs_next: [] };
  const tiles: Array<[string, number, string]> = [['Slot requests to answer', o.requests_open, '/staff/bookings?status=requested'], ['New leads', o.leads_new, '/staff/leads'], ['Open To-dos', o.todos_open, '/staff/todos'],
    ['Booked slots', o.booked, '/staff/bookings?status=booked'], ['Artwork missing', o.artwork_missing, '/staff/bookings?status=booked'], ['Visitors now', o.visitors_live, '/staff/visitors']];
  const todos = (h.todos ?? []).filter((t) => !t.done_at).slice(0, 5);
  const alerts = (h.alerts ?? []).filter((a) => !a.read_at).slice(0, 5);
  return (
    <Screen>
      <H1>Overview</H1>
      <P quiet>What needs a person right now.</P>
      {h.overview ? null : <Note kind="warn">The counts did not load this time. The page tries again in a moment.</Note>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {tiles.map(([label, n, href], i) => (
          <View key={label} style={{ width: '31.5%' }}>
            <Enter index={i}>
              {/* a page that is not in the role's menu (Visitors, for Operations and Finance) is a number, not a link */}
              <Pressy role={menuHas(me, href) ? 'link' : undefined} disabled={!menuHas(me, href)} label={`${n} ${label}`} onPress={() => go(href)}>
                <View style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 12, padding: space.m, minHeight: 88 }}>
                  <Text style={{ fontSize: type.h1, fontWeight: '800', color: c.text }}>{n}</Text>
                  <Text style={{ fontSize: type.small, color: c.text2 }}>{label}</Text>
                </View>
              </Pressy>
            </Enter>
          </View>))}
      </View>
      <Card>
        <H2>Next runs</H2>
        {o.runs_next.length === 0 ? <P quiet>No runs are planned yet. They are planned each night.</P> : o.runs_next.map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: space.s, paddingVertical: space.xs }}>
            <Text style={{ fontWeight: '600', color: c.text, fontSize: type.body }}>{r.area}, {day(r.run_date)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}><Text style={{ color: c.text2, fontSize: type.small }}>{r.open_slots} of {r.capacity} open</Text><StaffBadge status={r.status} /></View>
          </View>))}
      </Card>
      <Card>
        <H2>To do</H2>
        {todos.length === 0 ? <Empty title="Nothing open" /> : todos.map((t) => <Row key={t.id} title={t.title} detail={t.due ? `Due ${day(t.due)}` : undefined} onPress={() => go('/staff/todos')} />)}
      </Card>
      <Card>
        <H2>Alerts</H2>
        {alerts.length === 0 ? <Empty title="No unread alerts" /> : alerts.map((a) => <Row key={a.id} title={a.title} detail={when(a.created_at)} onPress={() => go('/staff/alerts')} />)}
      </Card>
      {h.hub ? (
        <Card>
          <H2>Almash hub numbers</H2>
          {HUB.map(([k, label]) => <Row key={k} title={label} trailing={String(h.hub?.[k] ?? 0)} />)}
        </Card>) : null}
      <P quiet>Signed in as {me.role_label}.</P>
      <Button kind="quiet" title="Sign out" onPress={staffSignOut} />
    </Screen>
  );
}

export function StaffHome({ path }: RouteProps) {
  return <StaffGate path={path}>{(me) => <Overview me={me} />}</StaffGate>;
}
