import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { Answer } from '@almash/kit/native-app/api-core';
import { Button, Card, Enter, H2, Note, P, Skeleton, useTheme } from '../../ui';
import { space, type } from '../../theme';

/** Load something, keep it, reload on demand. A 'auth' answer calls onAuth (the session ended). */
export function useLoad<T>(fn: () => Promise<Answer<T>>, onAuth?: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const load = useCallback(async () => {
    const r = await fn();
    if (r.ok) { setData(r.data); setErr(null); } else { setErr({ text: r.error, code: r.code }); if (r.code === 'auth' || r.code === 'not_found') onAuth?.(); }
  }, [fn, onAuth]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return { data, err, reload: load };
}

export interface PageRow { key: string; node: ReactNode }
/** One screen as a list of rows with the shared pull-down (refresh, search, actions), loading skeleton and error state. */
export function PullPage({ rows, loading, err, onRefresh, onTryAgain, actions, onAction, hasSearch, onSearch, header }: {
  rows: PageRow[]; loading: boolean; err: string | null; onRefresh: () => Promise<unknown>; onTryAgain?: () => void;
  actions?: Array<{ id: string; label: string }>; onAction?: (id: string) => void; hasSearch?: boolean; onSearch?: () => void; header?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList data={rows} keyExtractor={(r: PageRow) => r.key} actions={actions} onAction={onAction ?? (() => {})} onRefresh={onRefresh} hasSearch={hasSearch} onSearch={onSearch}
        contentContainerStyle={{ padding: space.l, gap: space.m }}
        header={header}
        ListHeaderComponent={err ? <View style={{ gap: space.s }}><Note kind="bad">{err}</Note>{onTryAgain ? <Button title="Try again" onPress={onTryAgain} /> : null}</View> : null}
        ListEmptyComponent={loading && !err ? <Skeleton lines={6} /> : null}
        renderItem={({ item, index }: { item: PageRow; index: number }) => <Enter index={index}>{item.node}</Enter>} />
    </View>
  );
}

export function Tiles({ tiles }: { tiles: Array<{ label: string; value: string }> }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s }}>
      {tiles.map((t) => (
        <Card key={t.label}>
          <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{t.label}</Text>
          <Text accessibilityLabel={`${t.label}: ${t.value}`} style={{ color: c.text, fontSize: type.h1, fontWeight: '800' }}>{t.value}</Text>
        </Card>
      ))}
    </View>
  );
}

export function Heading({ children }: { children: ReactNode }) { return <H2>{children}</H2>; }
export function Lines({ lines }: { lines: string[] }) { return <View style={{ gap: space.xs }}>{lines.map((l, i) => <P key={i} quiet>{l}</P>)}</View>; }
/** A label and its value on one line, for a table row drawn as a card. */
export function Pair({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  if (!value) return null;
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text2, fontSize: type.small }}>{label}</Text><Text style={{ color: c.text, fontSize: type.small, fontWeight: '600', flexShrink: 1, textAlign: 'right' }}>{value}</Text></View>;
}
