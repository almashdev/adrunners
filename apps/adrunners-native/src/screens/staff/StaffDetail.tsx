import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, H1, H2, Note, P, Screen, Sheet, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { Value } from './api';
import { staffApi } from './session';
import { StaffBadge } from './StaffBadge';

export interface DetailAction { label: string; name: string; p: Record<string, Value>; confirm?: string; kind?: 'primary' | 'accent' | 'quiet' }
export interface DetailSection { title: string; rows: Array<[string, string | number | null | undefined]>; children?: ReactNode }

/** A staff record: title, status, sections of label and value rows, and actions that run a site write after a confirm sheet. */
export function StaffDetail({ title, sub, status, sections, actions = [], onChanged, children }: { title: string; sub?: string; status?: string; sections: DetailSection[]; actions?: DetailAction[]; onChanged?: () => void; children?: ReactNode }) {
  const { c } = useTheme();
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
    <Screen>
      <H1>{title}</H1>
      {sub ? <P quiet>{sub}</P> : null}
      {status ? <View style={{ flexDirection: 'row' }}><StaffBadge status={status} /></View> : null}
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
      {sections.map((s) => (
        <Card key={s.title}>
          <H2>{s.title}</H2>
          {s.rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: space.xs }}>
              <Text style={{ color: c.text2, fontSize: type.small, flexShrink: 0 }}>{k}</Text>
              <Text selectable style={{ color: c.text, fontSize: type.body, flex: 1, textAlign: 'right' }}>{String(v)}</Text>
            </View>
          ))}
          {s.children}
        </Card>
      ))}
      {children}
      {actions.map((a) => <Button key={`${a.name}:${a.label}`} kind={a.kind ?? 'quiet'} title={a.label} busy={busy && ask === a} onPress={() => (a.confirm ? setAsk(a) : run(a))} />)}
      <Sheet open={ask !== null} onClose={() => setAsk(null)} title={ask?.label ?? ''}>
        <P>{ask?.confirm ?? ''}</P>
        <Button title={ask?.label ?? 'Confirm'} busy={busy} onPress={() => (ask ? run(ask) : undefined)} />
      </Sheet>
    </Screen>
  );
}
