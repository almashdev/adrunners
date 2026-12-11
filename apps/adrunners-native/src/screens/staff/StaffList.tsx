import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { PullAction } from '@almash/kit/native-app/pull-actions';
import { Button, Empty, Enter, H1, Note, P, Row, Screen, Sheet, Skeleton, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { Answer } from './api';
import { matches, newestFirst } from './form';
import { useLive } from './live';
import { StaffBadge } from './StaffBadge';

export interface ListFilter<T> { id: string; label: string; test: (row: T) => boolean }
export interface StaffListProps<T> {
  title: string; sub?: string;
  /** One read, e.g. () => staffApi.read<Lead[]>('leads'). An answer of { rows } is read too. */
  load: () => Promise<Answer<T[] | { rows: T[] }>>;
  rowKey: (row: T) => string;
  row: (row: T) => { title: string; detail?: string; trailing?: string; status?: string };
  onOpen?: (row: T) => void;
  filters?: ListFilter<T>[];
  /** Shows "New" in the pull tray. */
  onNew?: () => void;
  /** Live topics (the site's Live topics for the same page), polled every 20 seconds while the screen is open. */
  topics?: string[];
  empty: { title: string; body?: string };
  /** Keep the order the server gives (for lists the database already sorts), instead of newest first. */
  keepOrder?: boolean;
}

/** A staff list: pull to refresh, short pull for search, long pull for New and Filter; newest first; live refresh. */
export function StaffList<T>(p: StaffListProps<T>) {
  const { c } = useTheme();
  const [rows, setRows] = useState<T[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState(''); const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState<string | null>(null); const [picking, setPicking] = useState(false);
  const { load, keepOrder } = p;
  const reload = useCallback(async () => {
    const r = await load();
    if (!r.ok) { setErr(r.error); return; }
    const list = Array.isArray(r.data) ? r.data : (r.data?.rows ?? []);
    setErr(null); setRows(keepOrder ? list : newestFirst(list));
  }, [load, keepOrder]);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useLive(p.topics ?? [], reload);
  const actions: PullAction[] = [...(p.onNew ? [{ id: 'new', label: 'New' }] : []), ...(p.filters?.length ? [{ id: 'filter', label: 'Filter' }] : [])];
  const f = p.filters?.find((x) => x.id === filter);
  const shown = (rows ?? []).filter((r) => (!f || f.test(r)) && matches(r, q));
  return (
    <Screen scroll={false}>
      <H1>{p.title}</H1>
      {p.sub ? <P quiet>{p.sub}</P> : null}
      {err ? <Note kind="bad">{rows ? `${err} The list shows what loaded last.` : err}</Note> : null}
      {searching ? <TextInput autoFocus value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor={c.text2} accessibilityLabel="Search" returnKeyType="search"
        style={{ minHeight: 44, fontSize: type.input, color: c.text, borderWidth: 1, borderColor: c.line, borderRadius: 10, paddingHorizontal: space.m, backgroundColor: c.card }} /> : null}
      {f ? <Button kind="quiet" title={`Showing: ${f.label}. Show all`} onPress={() => setFilter(null)} /> : null}
      {rows === null && !err ? <Skeleton rows={6} /> : (
        <PullActionsList<T> data={shown} keyExtractor={p.rowKey} actions={actions} hasSearch onSearch={() => setSearching(true)} onRefresh={reload}
          onAction={(id) => { if (id === 'new') p.onNew?.(); if (id === 'filter') setPicking(true); }}
          contentContainerStyle={{ gap: space.s, paddingBottom: space.xl }}
          ListEmptyComponent={<Empty title={q || f ? 'Nothing matches' : p.empty.title} body={q || f ? 'Try another search or filter.' : p.empty.body} />}
          renderItem={({ item, index }) => { const v = p.row(item); return (
            <Enter index={index}>
              <View style={{ gap: space.xs }}>
                <Row title={v.title} detail={v.detail} trailing={v.trailing} onPress={p.onOpen ? () => p.onOpen!(item) : undefined} />
                {v.status ? <View style={{ flexDirection: 'row' }}><StaffBadge status={v.status} /></View> : null}
              </View>
            </Enter>); }} />
      )}
      <Sheet open={picking} onClose={() => setPicking(false)} title="Filter">
        {(p.filters ?? []).map((x) => <Button key={x.id} kind={x.id === filter ? 'primary' : 'quiet'} title={x.label} onPress={() => { setFilter(x.id); setPicking(false); }} />)}
      </Sheet>
    </Screen>
  );
}
