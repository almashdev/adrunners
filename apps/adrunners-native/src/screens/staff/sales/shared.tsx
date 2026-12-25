import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Card, Columns, Empty, Enter, Failed, H1, H2, Note, P, Screen, Skeleton, success } from '../../../ui';
import { space } from '../../../theme';
import type { Answer, Value } from '../api';
import { staffApi } from '../session';
import { refusedSay, SaidNote, type Said } from '../SaidNote';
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

/** The same for any call that answers an Answer (the sales API). It loads again when `key` changes, never because `load` is a new function on each draw. */
export function useCall<T>(load: () => Promise<Answer<T>>, topics: string[] = [], key = '') {
  const latest = useRef(load);
  latest.current = load;
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = useCallback(async () => {
    setBusy(true);
    const r = await latest.current();
    setBusy(false);
    if (r.ok) { setData(r.data); setErr(null); } else setErr(r.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useLive(topics, reload);
  return { data, err, busy, reload };
}

/** A staff page: title, a line under it, pull to refresh, a loading skeleton and the error in plain words (what loaded last stays). */
export function Page({ title, sub, busy, onRefresh, err, loaded, children }: { title: string; sub?: string; busy: boolean; onRefresh: () => void; err: string | null; loaded: boolean; children: ReactNode }) {
  return (
    <Screen onRefresh={onRefresh} refreshing={busy && loaded}>
      <H1>{title}</H1>
      {sub ? <P quiet>{sub}</P> : null}
      {err && loaded ? <Note kind="warn">{`${err} The page shows what loaded last.`}</Note> : null}
      {loaded ? <Columns>{children}</Columns> : err ? <Failed text={err} onRetry={onRefresh} /> : <Skeleton cards={4} />}
    </Screen>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <Card><H2>{title}</H2>{children}</Card>;
}

export { KV as Fact, Small } from '../../../ui';

export { Empty, Enter };

/** One site write by action name. Says the site's own words after it (or the database's refusal). */
export function ActButton({ label, name, p, kind = 'quiet', onDone, disabled }: { label: string; name: string; p: Record<string, Value>; kind?: 'primary' | 'accent' | 'quiet'; onDone?: () => void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  async function run() {
    setBusy(true); setSaid(null);
    const r = await staffApi.act(name, p);
    setBusy(false);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); onDone?.(); } else setSaid(refusedSay(r));
  }
  return (
    <View style={{ gap: space.xs }}>
      <Button kind={kind} title={label} busy={busy} disabled={disabled} onPress={run} />
      {said ? <SaidNote said={said} /> : null}
    </View>
  );
}
