import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Empty, Enter, H1, H2, Note, P, Pressy, Screen, Sheet, Skeleton, success, useTheme } from '../../../ui';
import { radius, space, type } from '../../../theme';
import type { Answer, StaffMe, Value } from '../api';
import { useLive } from '../live';
import { staffApi } from '../session';
import { StaffBadge } from '../StaffBadge';
import { StaffGate } from '../StaffGate';
import { StaffForm } from '../StaffForm';
import type { FieldSpec } from '../form';
import { openStaffFile } from './native';

/** A card with a heading. */
export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return <Card><View style={{ gap: space.s }}>{title ? <H2>{title}</H2> : null}{children}</View></Card>;
}

/** The one next step at the top of a page, with its button when there is something to press. */
export function NextStep({ title, detail, children }: { title: string; detail: string; children?: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ borderWidth: 2, borderColor: c.accent, borderRadius: radius.outer, backgroundColor: c.card, padding: space.l, gap: space.s }}><H2>{title}</H2><P quiet>{detail}</P>{children}</View>;
}

/** Choices on one line that wraps: the parts of a page, or a filter. A dot marks the part that holds the next step. */
export function Pick({ items, on, onPick, label }: { items: Array<{ id: string; label: string; dot?: boolean }>; on: string; onPick: (id: string) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {items.map((t) => (
        <Pressy key={t.id} role="tab" label={`${t.label}${t.id === on ? ', open' : ''}${t.dot ? ', next step is here' : ''}`} onPress={() => onPick(t.id)}>
          <View style={{ flexDirection: 'row', gap: space.xs, paddingHorizontal: space.m, minHeight: 44, alignItems: 'center', borderRadius: radius.inner, borderWidth: 1, borderColor: t.id === on ? c.ink : c.line, backgroundColor: t.id === on ? c.ink : c.card }}>
            <Text style={{ color: t.id === on ? c.onInk : c.text, fontSize: type.body, fontWeight: '600' }}>{t.label}</Text>
            {t.dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} /> : null}
          </View>
        </Pressy>))}
    </View>
  );
}

/** How full a run is. */
export function Fill({ booked, capacity }: { booked: number; capacity: number }) {
  const { c } = useTheme();
  const pct = capacity > 0 ? Math.min(100, Math.round((booked / capacity) * 100)) : 0;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, overflow: 'hidden' }}><View style={{ width: `${pct}%`, height: 8, backgroundColor: c.accent }} /></View>
      <Text style={{ color: c.text2, fontSize: type.small }}>{`${booked} of ${capacity} booked`}</Text>
    </View>
  );
}

/** Label and value rows (empty values are left out, as the site does). */
export function Facts({ rows }: { rows: Array<[string, string | number | null | undefined]> }) {
  const { c } = useTheme();
  return (
    <View>
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: space.xs }}>
          <Text style={{ color: c.text2, fontSize: type.small, flexShrink: 0 }}>{k}</Text>
          <Text selectable style={{ color: c.text, fontSize: type.body, flex: 1, textAlign: 'right' }}>{String(v)}</Text>
        </View>))}
    </View>
  );
}

/** A line of text with a small quiet second line. */
export function Line({ children, sub }: { children: ReactNode; sub?: string }) {
  const { c } = useTheme();
  return <View style={{ paddingVertical: space.xs }}><Text selectable style={{ color: c.text, fontSize: type.body }}>{children}</Text>{sub ? <Text selectable style={{ color: c.text2, fontSize: type.small }}>{sub}</Text> : null}</View>;
}

/** One site write behind a confirm sheet when `confirm` is given. Shows the site's words after it. */
export function ActButton({ label, name, p, confirm, kind = 'quiet', onDone }: { label: string; name: string; p: Record<string, Value>; confirm?: string; kind?: 'primary' | 'accent' | 'quiet'; onDone?: () => void }) {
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
      <Sheet open={ask} onClose={() => setAsk(false)} title={label}><P>{confirm ?? ''}</P><Button title={label} busy={busy} onPress={run} /></Sheet>
    </View>
  );
}

/** A form that stays closed until asked for (the site's forms sit open; on a phone they would fill the screen). */
export function Disclose({ title, children, open: start = false }: { title: string; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <View style={{ gap: space.s }}>
      <Button kind="quiet" title={open ? `Hide: ${title}` : title} onPress={() => setOpen(!open)} />
      {open ? children : null}
    </View>
  );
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
  if (!d) return <Screen><H1>{title}</H1>{err ? <><Note kind="bad">{err}</Note><Button title="Try again" onPress={reload} /></> : <Skeleton rows={6} />}</Screen>;
  return (
    <Screen>
      <H1>{title}</H1>
      {sub ? <P quiet>{sub}</P> : null}
      {err ? <Note kind="bad">{`${err} The page shows what loaded last.`}</Note> : null}
      {render(d, reload, me)}
    </Screen>
  );
}

/** Rows as cards that enter one after the other; empty shows the site's empty words. */
export function Rows<T>({ rows, empty, render }: { rows: T[]; empty: string; render: (r: T, i: number) => ReactNode }) {
  if (rows.length === 0) return <Empty title={empty} />;
  return <View style={{ gap: space.s }}>{rows.map((r, i) => <Enter key={i} index={i}>{render(r, i)}</Enter>)}</View>;
}
