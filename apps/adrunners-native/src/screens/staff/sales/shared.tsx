import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Empty, Enter, H1, H2, Note, P, Skeleton, success, useTheme } from '../../../ui';
import { space, type } from '../../../theme';
import type { Answer, Value } from '../api';
import { staffApi } from '../session';
import { useLive } from '../live';

/** One door read by name that reloads on pull and when the screen's live topics move. */
export function useRead<T>(name: string, p: Record<string, Value> = {}, topics: string[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(p);
  const reload = useCallback(async () => {
    setBusy(true);
    const r = await staffApi.read<T>(name, JSON.parse(key) as Record<string, Value>);
    setBusy(false);
    if (r.ok) { setData(r.data); setErr(null); } else setErr(r.error);
  }, [name, key]);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useLive(topics, reload);
  return { data, err, busy, reload };
}

/** The same for any call that answers an Answer (the sales API). */
export function useCall<T>(load: () => Promise<Answer<T>>, topics: string[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = useCallback(async () => {
    setBusy(true);
    const r = await load();
    setBusy(false);
    if (r.ok) { setData(r.data); setErr(null); } else setErr(r.error);
  }, [load]);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useLive(topics, reload);
  return { data, err, busy, reload };
}

/** A staff page: title, a line under it, pull to refresh, a loading skeleton and the error in plain words (what loaded last stays). */
export function Page({ title, sub, busy, onRefresh, err, loaded, children }: { title: string; sub?: string; busy: boolean; onRefresh: () => void; err: string | null; loaded: boolean; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: space.l, gap: space.m, paddingBottom: space.xl }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={busy && loaded} onRefresh={onRefresh} />}>
      <H1>{title}</H1>
      {sub ? <P quiet>{sub}</P> : null}
      {err ? <Note kind="bad">{loaded ? `${err} The page shows what loaded last.` : err}</Note> : null}
      {loaded ? children : err ? null : <Skeleton rows={6} />}
    </ScrollView>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <Card><H2>{title}</H2>{children}</Card>;
}

export function Fact({ k, v }: { k: string; v: string | number | null | undefined }) {
  const { c } = useTheme();
  if (v === null || v === undefined || v === '') return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: space.xs }}>
      <Text style={{ color: c.text2, fontSize: type.small, flexShrink: 0 }}>{k}</Text>
      <Text selectable style={{ color: c.text, fontSize: type.body, flex: 1, textAlign: 'right' }}>{String(v)}</Text>
    </View>
  );
}

export function Small({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={{ color: c.text2, fontSize: type.small }}>{children}</Text>;
}

export { Empty, Enter };

/** One site write by action name. Says the site's own words after it (or the database's refusal). */
export function ActButton({ label, name, p, kind = 'quiet', onDone, disabled }: { label: string; name: string; p: Record<string, Value>; kind?: 'primary' | 'accent' | 'quiet'; onDone?: () => void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  async function run() {
    setBusy(true); setSaid(null);
    const r = await staffApi.act(name, p);
    setBusy(false);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); onDone?.(); } else setSaid({ ok: false, m: r.error });
  }
  return (
    <View style={{ gap: space.xs }}>
      <Button kind={kind} title={label} busy={busy} disabled={disabled} onPress={run} />
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
    </View>
  );
}
