import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, Text } from 'react-native';
import { longDate, type Update } from '../api';
import { api } from '../session';
import { Card, Empty, Enter, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { space } from '../theme';

export function Updates() {
  const { c } = useTheme();
  const [rows, setRows] = useState<Update[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.updates(); if (r.ok) { setRows(r.data.rows); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <Screen scroll={false}>
      {err ? <Note kind="bad">{err}</Note> : null}
      {rows === null ? <Skeleton rows={5} /> : (
        <FlatList data={rows} keyExtractor={(r, i) => `${r.code}-${r.at}-${i}`} contentContainerStyle={{ gap: space.m }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListEmptyComponent={<Empty title="All caught up" body="Quotes, payments, proofs and run updates show here as they happen." />}
          renderItem={({ item, index }) => (
            <Enter index={index}>
              <Card><Text numberOfLines={3} style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{item.title}</Text><P quiet>{item.number ? `${item.number} · ` : ''}{longDate(item.at)}</P></Card>
            </Enter>
          )} />
      )}
    </Screen>
  );
}
