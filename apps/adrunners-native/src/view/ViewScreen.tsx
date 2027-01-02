import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, RefreshControl, View } from 'react-native';
import type { Act, ActResult, ViewDoc } from '@almash/kit/native-app/view';
import { query, type Answer, type createClient } from '@almash/kit/native-app/api-core';
import { localAnchor, splitHash } from '@almash/kit/native-app/anchors';
import { hasFile } from '@almash/kit/native-app/files-logic';
import { saveAndShare } from '@almash/kit/native-app/files';
import { Button, Failed, H1, KeyboardSafe, Note, Said, Screen, SearchField, SightContext, Skeleton, useInFront, useKeepPlace, useSides, useTheme, useWide } from '../ui';
import { useBack } from '../Offline';
import { space } from '../theme';
import { PageRow, type CustomBlocks, type Run } from './Blocks';
import { rowIndex, rowsOf, type RowItem } from './rows';

type Views = Pick<ReturnType<typeof createClient>, 'get' | 'post'>;
const split = (to: string) => { const { path } = splitHash(to); const i = path.indexOf('?'); return i < 0 ? { path, q: '' } : { path: path.slice(0, i), q: path.slice(i + 1) }; };
/** The last good answer of each page while the app runs: a page opened again shows at once and then checks for news. */
const kept = new Map<string, ViewDoc>();
const KEEP = 40;
const confirmAct = (a: Act): Promise<boolean> => (a.confirm ? new Promise((res) => Alert.alert(a.label, a.confirm, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: a.label, style: a.kind === 'danger' ? 'destructive' : 'default', onPress: () => res(true) }], { onDismiss: () => res(false) })) : Promise.resolve(true));

/** Any page of the site as a native screen: the server answers GET /v/<path> with a view document (the kit's contract), this draws it. Pull to
 *  refresh, search and actions at the top where the page has them, live reload while in front, anchors, and the last answer when offline. */
export function ViewScreen({ path, views, go: goOut, custom }: { path: string; views: Views; go: (to: string) => void; custom?: CustomBlocks }) {
  const { c } = useTheme();
  const { max } = useWide();
  const side = useSides();
  const front = useInFront();
  const { path: p, q } = split(path);
  const id = `${p}?${q}`;
  const [doc, setDoc] = useState<ViewDoc | null>(() => kept.get(id) ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [term, setTerm] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const qs = useRef(new URLSearchParams(q));
  const list = useRef<FlatList<RowItem>>(null);
  const keep = useKeepPlace((y, animated) => list.current?.scrollToOffset({ offset: y, animated }));
  const rows = useMemo(() => rowsOf(doc?.blocks), [doc]);
  const scrollTo = useCallback((hash: string) => { const i = rowIndex(rows, hash); if (i >= 0) list.current?.scrollToIndex({ index: i, animated: true, viewOffset: space.s }); }, [rows]);
  const go = useCallback((to: string) => { const a = localAnchor(to, p); if (a) scrollTo(a); else goOut(to); }, [p, scrollTo, goOut]);
  const want = splitHash(path).hash;
  const done = useRef(false);
  useEffect(() => { if (rows.length && want && !done.current) { done.current = true; const t = setTimeout(() => scrollTo(want), 250); return () => clearTimeout(t); } }, [rows, want, scrollTo]);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = useCallback(async () => {
    const r = await views.get<ViewDoc>(`/v${p}${query(Object.fromEntries(qs.current))}`);
    if (!alive.current) return;
    if (r.ok) { setDoc(r.data); setErr(null); if (!qs.current.get('q')) { kept.delete(id); kept.set(id, r.data); if (kept.size > KEEP) kept.delete(kept.keys().next().value!); } }
    else if (r.doc && typeof r.doc === 'object' && Array.isArray((r.doc as ViewDoc).blocks)) { setDoc(r.doc as ViewDoc); setErr(null); } // the server's own page for a missing address
    else setErr(r.error);
  }, [p, id, views]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load);
  useEffect(() => { if (!doc?.live || !front) return; const t = setInterval(load, Math.max(5, doc.live) * 1000); return () => clearInterval(t); }, [doc?.live, front, load]);

  const toTop = () => list.current?.scrollToOffset({ offset: 0, animated: true });
  const run: Run = async (a, values = {}) => {
    if (!(await confirmAct(a))) return { ok: false };
    setBusy(true); setMsg(null);
    const body = { ...a.params, ...values };
    const r: Answer<ActResult> = hasFile(body) ? { ok: false, code: 'refused', error: 'This version of the app cannot send that file. Update the app.' } : await views.post<ActResult>(`/v${p}${query({ ...Object.fromEntries(qs.current), act: a.act })}`, body);
    const filed = r.ok && r.data.file ? await saveAndShare(r.data.file) : null;
    setBusy(false);
    if (!r.ok) { toTop(); setMsg({ ok: false, text: r.error }); return { ok: false, message: r.error }; }
    if (filed && !filed.ok) { const text = filed.message ?? 'That did not work. Try again.'; toTop(); setMsg({ ok: false, text }); return { ok: false, message: text }; }
    // the answer stands at the top of the page: a press low on it must not leave it out of sight (REQ-149)
    if (r.data.message) { setMsg({ ok: true, text: r.data.message }); toTop(); }
    if (r.data.to) go(r.data.to); else if (r.data.reload !== false) await load();
    return { ok: true, message: r.data.message };
  };
  const find = (v: string) => { if (v) qs.current.set('q', v); else qs.current.delete('q'); void load(); };
  if (!doc) return err ? <Screen><Failed text={err} onRetry={load} /></Screen> : <Screen><Skeleton lines={2} height={30} /><Skeleton lines={3} /><Skeleton cards={3} /></Screen>;
  return (
    <KeyboardSafe>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingLeft: side.left, paddingRight: side.right }}>
        <FlatList ref={list} {...keep} data={rows} keyExtractor={(r) => r.key} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets initialNumToRender={8} windowSize={11}
          onScrollToIndexFailed={(f) => { list.current?.scrollToOffset({ offset: f.averageItemLength * f.index, animated: false }); setTimeout(() => list.current?.scrollToIndex({ index: f.index, animated: true, viewOffset: space.s }), 250); }}
          contentContainerStyle={{ width: '100%', maxWidth: max, alignSelf: 'center', padding: space.l, paddingBottom: space.xl + side.bottom, gap: space.l }}
          refreshControl={<RefreshControl refreshing={pulling} tintColor={c.ink} colors={[c.ink]} progressBackgroundColor={c.card} onRefresh={async () => { setPulling(true); await load(); setPulling(false); }} />}
          ListHeaderComponentStyle={{ gap: space.m }}
          ListHeaderComponent={doc.title || doc.search || doc.pull?.length || err || msg ? <>
            {doc.title ? <H1>{doc.title}</H1> : null}
            {err ? <Note kind="warn">{`${err} This is what loaded last.`}</Note> : null}
            {msg ? <Said ok={msg.ok}>{msg.text}</Said> : null}
            {doc.search ? <SearchField value={term} onChange={(v) => { setTerm(v); if (!v) find(''); }} onSubmit={() => find(term.trim())} /> : null}
            {doc.pull?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{doc.pull.map((a) => <Button key={a.id} small kind="quiet" title={a.label} onPress={() => (a.act ? run(a.act) : a.to ? go(a.to) : undefined)} />)}</View> : null}
          </> : undefined}
          renderItem={({ item, index }) => <SightContext.Provider value={() => list.current?.scrollToIndex({ index, animated: true, viewOffset: space.l })}><PageRow row={item} ctx={{ go, run, busy }} custom={custom} /></SightContext.Provider>} />
      </View>
    </KeyboardSafe>
  );
}
