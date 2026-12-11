import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { api } from '../session';
import { Blocks } from '../blocks/Blocks';
import { AnchorCtx, scrollToAnchor, type Anchors } from '../blocks/anchors';
import { splitHref } from '../blocks/logic';
import type { PageDoc } from '../blocks/types';
import { Button, Empty, Note, Skeleton, useTheme } from '../ui';
import { space, type } from '../theme';
import { go } from '../nav';
import type { RouteProps } from './registry';

/** Any website page as native blocks: the server builds the page from the data the site reads (/api/m/v1/page). Loading, error and offline states included. A "#section" on the path scrolls to that section. */
export function PageScreen({ path }: RouteProps) {
  const { c } = useTheme();
  const nav = useNavigation();
  const [doc, setDoc] = useState<PageDoc | null>(null);
  const [err, setErr] = useState<{ text: string; missing: boolean; offline: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const { path: page, id: hash } = splitHref(path);
  const anchors = useMemo<Anchors>(() => ({ path: page, scroll, ys: new Map() }), [page]);
  const load = useCallback(async () => {
    setBusy(true);
    const r = await api.page(page || '/');
    setBusy(false);
    if (r.ok) { setDoc(r.data); setErr(null); try { nav.setOptions({ title: r.data.title }); } catch { /* the page sits in a tab, no header */ } }
    else {
      // an unknown page still answers with its 404 page
      const missing = (r as { data?: PageDoc }).data;
      if (r.code === 'not_found' && missing) { setDoc(missing); setErr(null); } else setErr({ text: r.error, missing: r.code === 'not_found', offline: r.code === 'offline' });
    }
  }, [page, nav]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useEffect(() => { if (doc && hash) { const t = setTimeout(() => scrollToAnchor(anchors, hash), 350); return () => clearTimeout(t); } return undefined; }, [doc, hash, anchors]);
  return (
    <AnchorCtx.Provider value={anchors}>
      <ScrollView ref={scroll} style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: space.l, gap: space.l }} refreshControl={<RefreshControl refreshing={busy && !!doc} onRefresh={load} />}>
        {doc?.trail?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
            {doc.trail.map(([label, href], i) => <Text key={i} accessibilityRole={href ? 'link' : undefined} onPress={href ? () => go(href) : undefined} style={{ color: href ? c.ink : c.text2, fontSize: type.small, paddingVertical: 8 }}>{label}{i < doc.trail!.length - 1 ? ' / ' : ''}</Text>)}
          </View>) : null}
        {doc ? <Blocks blocks={doc.blocks} /> : err ? (
          err.missing ? <Empty title="That page was not found" body="Check the address, or go back to the home page." />
            : <View style={{ gap: space.m }}><Note kind="bad">{err.text}</Note><Button title={err.offline ? 'Try again when you are back online' : 'Try again'} onPress={load} /></View>
        ) : <Skeleton lines={6} />}
      </ScrollView>
    </AnchorCtx.Provider>
  );
}
