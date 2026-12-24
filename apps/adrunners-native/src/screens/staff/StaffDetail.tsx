import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Card, Columns, H1, H2, KV, Note, P, Screen, Sheet, success } from '../../ui';
import { space } from '../../theme';
import type { Value } from './api';
import { staffApi } from './session';
import { StaffBadge } from './StaffBadge';

export interface DetailAction { label: string; name: string; p: Record<string, Value>; confirm?: string; kind?: 'primary' | 'accent' | 'quiet' }
export interface DetailSection { title: string; rows: Array<[string, string | number | null | undefined]>; children?: ReactNode }

/** A staff record: title, status, sections of label and value rows, and actions that run a site write after a confirm sheet. */
export function StaffDetail({ title, sub, status, sections, actions = [], onChanged, children }: { title: string; sub?: string; status?: string; sections: DetailSection[]; actions?: DetailAction[]; onChanged?: () => void; children?: ReactNode }) {
  const [ask, setAsk] = useState<DetailAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  async function run(a: DetailAction) {
    setBusy(true); setSaid(null);
    const r = await staffApi.act(a.name, a.p);
    setBusy(false); setAsk(null);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); onChanged?.(); } else setSaid({ ok: false, m: r.error });
  }
  return (
    <Screen onRefresh={onChanged}>
      <H1>{title}</H1>
      {sub ? <P quiet>{sub}</P> : null}
      {status ? <View style={{ flexDirection: 'row' }}><StaffBadge status={status} /></View> : null}
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
      <Columns>
        {sections.map((s) => { const rows = s.rows.filter(([, v]) => v !== null && v !== undefined && v !== ''); return <Card key={s.title}><H2>{s.title}</H2>{rows.length ? <View>{rows.map(([k, v], i) => <KV key={k} k={k} v={v} last={i === rows.length - 1} />)}</View> : null}{s.children}</Card>; })}
        {children}
      </Columns>
      <View style={{ gap: space.s }}>{actions.map((a) => <Button key={`${a.name}:${a.label}`} kind={a.kind ?? 'quiet'} title={a.label} busy={busy && ask === a} onPress={() => (a.confirm ? setAsk(a) : run(a))} />)}</View>
      <Sheet open={ask !== null} onClose={() => setAsk(null)} title={ask?.label ?? ''}>
        <P>{ask?.confirm ?? ''}</P>
        <Button title={ask?.label ?? 'Confirm'} busy={busy} onPress={() => (ask ? run(ask) : undefined)} />
      </Sheet>
    </Screen>
  );
}
