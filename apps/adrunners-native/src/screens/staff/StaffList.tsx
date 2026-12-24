import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Empty, Enter, Failed, H1, Icon, Note, P, Screen, SearchField, Skeleton, useSides, useTheme, useWide, type IconName } from '../../ui';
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
  /** Shows a "New" button (its words: newLabel). */
  onNew?: () => void; newLabel?: string;
  /** Live topics (the site's Live topics for the same page), polled every 20 seconds while the screen is open. */
  topics?: string[];
  empty: { title: string; body?: string; icon?: IconName };
  /** Keep the order the server gives (for lists the database already sorts), instead of newest first. */
  keepOrder?: boolean;
  /** The filter that is on when the list opens. */
  first?: string | null;
}

/** A staff list: search and filters in sight, New at the top right, pull to refresh, newest first, live, two columns on a tablet. */
export function StaffList<T>(p: StaffListProps<T>) {
  const { c } = useTheme();
  const { columns } = useWide();
  const side = useSides();
  const [rows, setRows] = useState<T[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string | null>(p.first ?? null);
  const [pulling, setPulling] = useState(false);
  const { load, keepOrder } = p;
  const reload = useCallback(async () => {
    const r = await load();
    if (!r.ok) { setErr(r.error); return; }
    const got = Array.isArray(r.data) ? r.data : r.data?.rows;
    const list = Array.isArray(got) ? got.filter((x) => x !== null && x !== undefined) : [];
    setErr(null); setRows(keepOrder ? list : newestFirst(list));
  }, [load, keepOrder]);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  useLive(p.topics ?? [], reload);
  const f = p.filters?.find((x) => x.id === filter);
  const shown = (rows ?? []).filter((r) => (!f || f.test(r)) && matches(r, q));
  const head = (
    <View style={{ gap: space.m, paddingBottom: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}><View style={{ flex: 1 }}><H1>{p.title}</H1></View>{p.onNew ? <Button small icon="plus" title={p.newLabel ?? 'New'} onPress={p.onNew} /> : null}</View>
      {p.sub ? <P quiet>{p.sub}</P> : null}
      {err && rows ? <Note kind="warn">{`${err} The list shows what loaded last.`}</Note> : null}
      {rows && (rows.length > 6 || q) ? <SearchField value={q} onChange={setQ} label={`Search ${p.title.toLowerCase()}`} /> : null}
      {p.filters?.length && rows?.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -space.l }} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l }}><Chip label={`All ${rows.length}`} on={!f} onPress={() => setFilter(null)} />{p.filters.map((x) => <Chip key={x.id} label={`${x.label} ${rows.filter(x.test).length}`} on={x.id === filter} onPress={() => setFilter(x.id === filter ? null : x.id)} />)}</ScrollView> : null}
    </View>);
  if (rows === null) return <Screen>{head}{err ? <Failed text={err} onRetry={reload} /> : <Skeleton rows={6} />}</Screen>;
  return (
    <Screen scroll={false} pad={false}>
      <FlatList<T> key={columns} numColumns={columns} data={shown} keyExtractor={p.rowKey} contentContainerStyle={{ gap: space.m, padding: space.l, paddingBottom: space.xl + side.bottom }} columnWrapperStyle={columns > 1 ? { gap: space.m } : undefined}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" ListHeaderComponent={head}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={c.ink} colors={[c.ink]} progressBackgroundColor={c.card} onRefresh={async () => { setPulling(true); await reload(); setPulling(false); }} />}
        ListEmptyComponent={q || f ? <Empty icon="search" title="Nothing matches" body="Try another search or filter." /> : <Empty icon={p.empty.icon} title={p.empty.title} body={p.empty.body} />}
        renderItem={({ item, index }) => { const v = p.row(item); return (
          <View style={{ flex: 1 / columns }}><Enter index={index}>
            <Card onPress={p.onOpen ? () => p.onOpen!(item) : undefined} label={[v.title, v.detail, v.trailing].filter(Boolean).join(', ')} style={{ padding: space.m + 2, gap: space.s }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text numberOfLines={2} style={{ color: c.text, fontSize: type.body, lineHeight: 22, fontWeight: '700' }}>{v.title}</Text>
                  {v.detail ? <Text numberOfLines={3} style={{ color: c.text2, fontSize: type.small + 1, lineHeight: 20 }}>{v.detail}</Text> : null}
                </View>
                {p.onOpen ? <Icon name="chevron-right" size={18} color={c.text2} /> : null}
              </View>
              {v.status || v.trailing ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>{v.status ? <StaffBadge status={v.status} /> : <View />}{v.trailing ? <Text style={{ flexShrink: 1, color: c.text, fontSize: type.small + 1, fontWeight: '600', textAlign: 'right' }}>{v.trailing}</Text> : null}</View> : null}
            </Card>
          </Enter></View>); }} />
    </Screen>
  );
}
