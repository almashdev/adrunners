import { useCallback, useEffect, useState } from 'react';
import { go } from '../../nav';
import { Button, Card, Field, H1, P, Row, Screen } from '../../ui';
import type { NavGroup, StaffMe } from './api';
import { useLive } from './live';
import { staffApi, staffMe, staffSignOut } from './session';
import { StaffGate } from './StaffGate';

interface Hit { kind: string; title: string; detail: string | null; url: string }

/** The More tab: the site's menu groups, each opening its pages, with what waits behind them, and the staff search. */
function More({ me: first }: { me: StaffMe }) {
  const [me, setMe] = useState(first);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; hits: Hit[] } | null>(null);
  const reload = useCallback(async () => { const m = await staffMe(true); if (m) setMe(m); }, []);
  useLive(['bookings', 'leads', 'todos', 'runs', 'money', 'alerts', 'chat', 'phone'], reload);
  const words = q.trim().toLowerCase();
  useEffect(() => {
    if (words.length < 2) return;
    let live = true;
    const t = setTimeout(async () => { const r = await staffApi.read<Hit[]>('jump', { q: words }); if (live && r.ok) setFound({ q: words, hits: r.data }); }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [words]);
  const groups: NavGroup[] = me.groups ?? [{ id: 'all', label: 'Pages', count: 0, items: me.nav.map((n) => ({ ...n, count: 0 })) }];
  const pages = words.length < 2 ? [] : groups.flatMap((g) => g.items.filter((i) => i.label.toLowerCase().includes(words)).map((i) => ({ title: i.label, detail: g.label, url: i.href })));
  const hits = [...pages, ...(found?.q === words ? found.hits : [])];
  return (
    <Screen>
      <H1>More</H1>
      <P quiet>{me.role_label}</P>
      <Field label="Search bookings, businesses and pages" value={q} onChangeText={setQ} maxLength={60} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
      {words.length >= 2 ? (
        <Card>{hits.length === 0 ? <P quiet>{found?.q === words ? 'Nothing found. Try a booking number, a business or a page.' : 'Searching'}</P> : hits.map((h) => <Row key={`${h.url}-${h.title}`} title={h.title} detail={h.detail ?? undefined} onPress={() => { setQ(''); go(h.url); }} />)}</Card>
      ) : groups.map((g) => (
        <Card key={g.id}>
          <Row title={g.label} detail={open === g.id ? undefined : g.items.map((i) => i.label).join(', ')} trailing={g.count > 0 ? `${g.count} waiting` : undefined} onPress={() => setOpen(open === g.id ? null : g.id)} />
          {open === g.id ? g.items.map((i) => <Row key={i.href} title={i.label} trailing={i.count > 0 ? String(i.count) : undefined} onPress={() => go(i.href)} />) : null}
        </Card>))}
      <Button kind="quiet" title="Sign out" onPress={staffSignOut} />
    </Screen>
  );
}
export function StaffMore() { return <StaffGate path="/staff">{(me) => <More me={me} />}</StaffGate>; }
