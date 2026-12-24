import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Columns, Empty, Enter, Failed, Fold, H1, H2, KV, Note, P, Screen, Sheet, Skeleton, success, useTheme } from '../../../ui';
import { whole } from '../../../layout';
import { space, type } from '../../../theme';
import type { Answer, StaffMe, Value } from '../api';
import { useLive } from '../live';
import { staffApi } from '../session';
import { StaffBadge } from '../StaffBadge';
import { dots } from '../words';
import { StaffGate } from '../StaffGate';
import { StaffForm } from '../StaffForm';
import type { FieldSpec } from '../form';
import { openStaffFile } from './native';

/** A card with a heading. */
export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return <Card><View style={{ gap: space.m }}>{title ? <H2>{title}</H2> : null}{children}</View></Card>;
}

/** Label and value rows (empty values are left out, as the site does). */
export function Facts({ rows }: { rows: Array<[string, string | number | null | undefined]> }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== '');
  return shown.length ? <View>{shown.map(([k, v], i) => <KV key={k} k={k} v={v} last={i === shown.length - 1} />)}</View> : null;
}

/** A line of text with a small quiet second line. */
export function Line({ children, sub }: { children: ReactNode; sub?: string }) {
  const { c } = useTheme();
  return <View style={{ gap: 2 }}><Text selectable style={{ color: c.text, fontSize: type.body, lineHeight: 22, fontWeight: '600' }}>{children}</Text>{sub ? <Text selectable style={{ color: c.text2, fontSize: type.small + 1, lineHeight: 20 }}>{dots(sub)}</Text> : null}</View>;
}

/** One site write behind a confirm sheet when `confirm` is given. Shows the site's words after it. */
export function ActButton({ label, name, p, confirm, kind = 'quiet', onDone }: { label: string; name: string; p: Record<string, Value>; confirm?: string; kind?: 'primary' | 'accent' | 'quiet' | 'danger'; onDone?: () => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  async function run() {
    setBusy(true); setSaid(null);
    const r = await staffApi.act(name, p);
    setBusy(false); setAsk(false);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); onDone?.(); } else setSaid({ ok: false, m: r.error });
  }
  return (
    <View style={{ gap: space.xs }}>
      <Button kind={kind} title={label} busy={busy && !ask} onPress={() => (confirm ? setAsk(true) : run())} />
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
      <Sheet open={ask} onClose={() => setAsk(false)} title={label}><P>{confirm ?? ''}</P><Button kind={kind === 'danger' ? 'danger' : 'primary'} title={label} busy={busy} onPress={run} /></Sheet>
    </View>
  );
}

/** A form that stays closed until asked for (the site's forms sit open; on a phone they would fill the screen). */
export function Disclose({ title, children, open: start = false }: { title: string; children: ReactNode; open?: boolean }) {
  return <Fold title={title} open={start}>{children}</Fold>;
}

/** A write form inside a Disclose. */
export function ActForm({ title, action, fields, extra, initial, send, onDone, open }: { title: string; action: string; fields: FieldSpec[]; extra?: Record<string, Value>; initial?: Record<string, string>; send?: string; onDone?: () => void; open?: boolean }) {
  return <Disclose title={title} open={open}><StaffForm action={action} fields={fields} extra={extra} initial={initial} send={send ?? title} onDone={() => onDone?.()} /></Disclose>;
}

/** A button that downloads a file (PDF, CSV, artwork) and opens the share sheet. */
export function FileButton({ label, path, filename, kind = 'quiet' }: { label: string; path: string; filename: string; kind?: 'primary' | 'accent' | 'quiet' }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <View style={{ gap: space.xs }}>
      <Button kind={kind} title={label} busy={busy} onPress={async () => { setBusy(true); setErr(await openStaffFile(path, filename)); setBusy(false); }} />
      {err ? <Note kind="bad">{err}</Note> : null}
    </View>
  );
}

export { StaffBadge };

/** A staff page that reads once, stays live on its topics, and shows loading, error and refresh in the site's words. */
export function OpsPage<T>({ path, title, sub, load, topics, children }: { path: string; title: string; sub?: string; load: () => Promise<Answer<T>>; topics?: string[]; children: (d: T, reload: () => void, me: StaffMe) => ReactNode }) {
  return <StaffGate path={path}>{(me) => <Loaded me={me} title={title} sub={sub} load={load} topics={topics} render={children} />}</StaffGate>;
}
function Loaded<T>({ me, title, sub, load, topics, render }: { me: StaffMe; title: string; sub?: string; load: () => Promise<Answer<T>>; topics?: string[]; render: (d: T, reload: () => void, me: StaffMe) => ReactNode }) {
  const [d, setD] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef(load);
  ref.current = load;
  const reload = useCallback(async () => { const r = await ref.current(); if (r.ok) { setD(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useLive(topics ?? [], reload);
  if (!d) return <Screen><H1>{title}</H1>{sub ? <P quiet>{sub}</P> : null}{err ? <Failed text={err} onRetry={reload} /> : <Skeleton cards={4} />}</Screen>;
  return (
    <Screen onRefresh={reload}>
      <H1>{title}</H1>
      {sub ? <P quiet>{sub}</P> : null}
      {err ? <Note kind="warn">{`${err} The page shows what loaded last.`}</Note> : null}
      <Columns>{render(d, reload, me)}</Columns>
    </Screen>
  );
}

/** Rows as cards that enter one after the other; empty shows the site's empty words. */
export function Rows<T>({ rows, empty, render }: { rows: T[]; empty: string; render: (r: T, i: number) => ReactNode }) {
  if (rows.length === 0) return <Empty title={empty} />;
  return <Columns gap={space.m}>{rows.map((r, i) => <Enter key={i} index={i}>{render(r, i)}</Enter>)}</Columns>;
}
whole<object>(Rows, Line);
