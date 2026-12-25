import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { Answer } from '@almash/kit/native-app/api-core';
import { Columns, Enter, Failed, Grid, H2, KV, Note, P, Screen, SearchField, Skeleton, Stat } from '../../ui';
import { useBack } from '../../Offline';
import { space } from '../../theme';

/** Load something, keep it, reload on demand. A 'auth' answer calls onAuth (the session ended). */
export function useLoad<T>(fn: () => Promise<Answer<T>>, onAuth?: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const load = useCallback(async () => {
    const r = await fn();
    if (r.ok) { setData(r.data); setErr(null); } else { setErr({ text: r.error, code: r.code }); if (r.code === 'auth' || r.code === 'not_found') onAuth?.(); }
  }, [fn, onAuth]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load);
  return { data, err, reload: load };
}

export interface PageRow { key: string; node: ReactNode; /** keeps the whole width on a tablet */ wide?: boolean }
/** One screen: a header, then rows (two columns on a tablet), pull to refresh, search in sight, a loading skeleton and the error with a way to try again. */
export function PullPage({ rows, header, loading, err, onRefresh, onTryAgain, hasSearch, search, onSearch }: {
  rows: PageRow[]; loading: boolean; err: string | null; onRefresh: () => Promise<unknown>; onTryAgain?: () => void;
  hasSearch?: boolean; search?: string; onSearch?: (v: string) => void; header?: ReactNode;
}) {
  return (
    <Screen onRefresh={onRefresh}>
      {header}
      {err && rows.length ? <Note kind="warn">{`${err} The page shows what loaded last.`}</Note> : null}
      {hasSearch && rows.length ? <SearchField value={search ?? ''} onChange={onSearch ?? (() => {})} /> : null}
      {rows.length ? <Columns>{rows.map((r, i) => (r.wide ? <View key={r.key}>{r.node}</View> : <Enter key={r.key} index={i}>{r.node}</Enter>))}</Columns> : err ? <Failed text={err} onRetry={onTryAgain ?? (() => { void onRefresh(); })} /> : loading ? <Skeleton cards={4} /> : null}
    </Screen>
  );
}
export const Tiles = ({ tiles }: { tiles: Array<{ label: string; value: string }> }) => <Grid min={140}>{tiles.map((t) => <Stat key={t.label} label={t.label} value={t.value} />)}</Grid>;

export function Heading({ children }: { children: ReactNode }) { return <H2>{children}</H2>; }
export function Lines({ lines }: { lines: string[] }) { return <View style={{ gap: space.xs }}>{lines.map((l, i) => <P key={i} quiet>{l}</P>)}</View>; }
/** A label and its value on one line, for a table row drawn as a card. */
export function Pair({ label, value }: { label: string; value: string }) {
  return <KV k={label} v={value} />;
}
