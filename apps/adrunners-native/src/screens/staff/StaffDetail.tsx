import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Card, Columns, H2, HeadBadges, KV, Note, P, Pair, Screen, Sheet, success, TodayHead } from '../../ui';
import { space } from '../../theme';
import type { Value } from './api';
import { staffApi } from './session';
import { refusedSay, SaidNote, type Said } from './SaidNote';
import { StaffBadge } from './StaffBadge';

export interface DetailAction { label: string; name: string; p: Record<string, Value>; confirm?: string; kind?: 'primary' | 'accent' | 'quiet'; /** the card it stands in, with this name over it */ group?: string }
export interface DetailSection { title: string; rows: Array<[string, string | number | null | undefined]>; children?: ReactNode }

/** A staff record: title, status, sections of label and value rows, and actions that run a site write after a confirm sheet. */
export function StaffDetail({ kind, title, sub, status, sections, actions = [], onChanged, children }: { /** what kind of record it is, over its name */ kind?: string; title: string; sub?: string; status?: string; sections: DetailSection[]; actions?: DetailAction[]; onChanged?: () => void; children?: ReactNode }) {
  const [ask, setAsk] = useState<DetailAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  async function run(a: DetailAction) {
    setBusy(true); setSaid(null);
    const r = await staffApi.act(a.name, a.p);
    setBusy(false); setAsk(null);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); onChanged?.(); } else setSaid(refusedSay(r));
  }
  const button = (a: DetailAction) => <Button key={`${a.name}:${a.label}`} kind={a.kind ?? 'quiet'} title={a.label} busy={busy && ask === a} onPress={() => (a.confirm ? setAsk(a) : run(a))} />;
  const groups = [...new Set(actions.flatMap((a) => a.group ?? []))], rest = actions.filter((a) => !a.group);
  return (
    <Screen onRefresh={onChanged}>
      <TodayHead record eyebrow={kind} title={title} lead={sub}>{status ? <HeadBadges><StaffBadge status={status} /></HeadBadges> : null}</TodayHead>
      {said ? <SaidNote said={said} /> : null}
      <Columns>
        {sections.map((s) => { const rows = s.rows.filter(([, v]) => v !== null && v !== undefined && v !== ''); return <Card key={s.title}><H2>{s.title}</H2>{rows.length ? <View>{rows.map(([k, v], i) => <KV key={k} k={k} v={v} last={i === rows.length - 1} />)}</View> : null}{s.children}</Card>; })}
        {children}
        {groups.map((g) => <Card key={g}><H2>{g}</H2><Pair>{actions.filter((a) => a.group === g).map(button)}</Pair></Card>)}
      </Columns>
      {rest.length ? <Pair>{rest.map(button)}</Pair> : null}
      <Sheet open={ask !== null} onClose={() => setAsk(null)} title={ask?.label ?? ''}>
        <P>{ask?.confirm ?? ''}</P>
        <Button title={ask?.label ?? 'Confirm'} busy={busy} onPress={() => (ask ? run(ask) : undefined)} />
      </Sheet>
    </Screen>
  );
}
