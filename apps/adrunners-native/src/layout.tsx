import { Children, createContext, Fragment, isValidElement, useContext, useEffect, useLayoutEffect, useReducer, useRef, type ReactNode } from 'react';
import { Dimensions, Keyboard, Platform, TextInput, useWindowDimensions, View, type HostInstance, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { useHinge } from 'expo-hinge';
import { foldHalf, liftFor, listWidth, pageSize, PANES_AT, placeCards, samePlace, wholeOnes, type Cls } from './layout-logic';
import { usePageMoved } from './page-top';
import { space } from './theme';

// Phones, folding phones, tablets and windows beside another app. A screen learns how wide its own part of the window is (a side bar, a
// list beside it and both safe areas take some) and gets columns to use it. Folding or opening the phone only changes numbers here, never
// the tree: what was typed, opened or scrolled stays. No device names and no orientation: only width decides (layout-logic.ts).
const Taken = createContext({ bar: 0, pane: 0 });
/** Inside a column there is no room for more columns. */
const InColumn = createContext(false);
/** The shell says how much of the window its side bar takes. */
export function TakenWidth({ value, children }: { value: number; children: ReactNode }) { return <Taken.Provider value={{ bar: value, pane: 0 }}>{children}</Taken.Provider>; }

/** The safe areas of the whole window. A tab or a pane only sees the ones at its own edges; a pop-up covers the window. */
const EdgesCtx = createContext<EdgeInsets | null>(null);
export function WindowEdges({ children }: { children: ReactNode }) { return <EdgesCtx.Provider value={useSafeAreaInsets()}>{children}</EdgesCtx.Provider>; }
export function useWindowEdges(): EdgeInsets { const own = useSafeAreaInsets(); return useContext(EdgesCtx) ?? own; }

export function useWide(): { width: number; height: number; cls: Cls; columns: 1 | 2; max: number | undefined } {
  const { width: w, height } = useWindowDimensions();
  const taken = useContext(Taken), side = useSafeAreaInsets(), narrow = useContext(InColumn);
  const width = w - taken.bar - taken.pane - side.left - side.right;
  const p = pageSize(w - taken.pane, width);
  return { width, height, ...p, columns: narrow ? 1 : p.columns };
}
/** Half open: the half of the screen a pop-up belongs in. iPhone Duo only: Android's own folds can lie the other way and do not say so. */
export function useFoldHalf(): 'right' | 'bottom' | null {
  const win = useWindowDimensions(), hinge = useHinge();
  return foldHalf(Platform.OS === 'ios' && hinge?.status === 'partiallyOpen', win, Dimensions.get('screen'));
}

/** A list, with the record picked from it beside it where there is room, else over it. Both stay as they were when the phone folds. */
export function Panes({ list, detail, open }: { list: ReactNode; detail: ReactNode; open: boolean }) {
  const { width } = useWide(), taken = useContext(Taken), side = useSafeAreaInsets();
  const two = width >= PANES_AT, mine = listWidth(width);
  // `width`, not `flexBasis`: React Native keeps the first flexBasis it worked out, so the list was 0 wide after the phone was opened
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ display: open && !two ? 'none' : 'flex', flexGrow: 0, flexShrink: 0, width: two ? mine + side.left : '100%', minWidth: 0 }}>
        <Taken.Provider value={two ? { bar: taken.bar, pane: taken.pane + width - mine } : taken}><SafeAreaInsetsContext.Provider value={two ? { ...side, right: 0 } : side}>{list}</SafeAreaInsetsContext.Provider></Taken.Provider>
      </View>
      <View style={{ display: open || two ? 'flex' : 'none', flex: 1, minWidth: 0 }}>
        <Taken.Provider value={two ? { bar: taken.bar, pane: taken.pane + mine } : taken}><SafeAreaInsetsContext.Provider value={two ? { ...side, left: 0 } : side}>{open || two ? detail : null}</SafeAreaInsetsContext.Provider></Taken.Provider>
      </View>
    </View>
  );
}
export const usePanes = (): boolean => useWide().width >= PANES_AT;

/** A button in a Pair is as tall as the one beside it. */
export const InPair = createContext(false);
/** Two or three buttons beside each other, each as wide as the next; more than three stand two in a row on a phone. */
export function Pair({ children }: { children: ReactNode }) {
  const all = flat(children);
  return <InPair.Provider value><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{all.map((x, i) => <View key={i} style={{ flexGrow: 1, flexBasis: all.length > 3 ? 140 : all.length > 2 ? 96 : 120, minWidth: 0 }}>{x}</View>)}</View></InPair.Provider>;
}

/** The children of a list, with fragments opened and nothing where a condition was false. */
export function flat(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((x) => (isValidElement<{ children?: ReactNode }>(x) && x.type === Fragment ? flat(x.props.children) : [x]));
}
/** What keeps the whole width between cards in columns: headings, sentences, notes, search, lists with columns of their own. */
const WHOLE = new WeakSet<object>([View]);
export const whole = <T extends object>(...parts: T[]) => parts.forEach((x) => WHOLE.add(x));
const isWhole = (x: ReactNode) => !isValidElement(x) || (typeof x.type !== 'string' && WHOLE.has(x.type as unknown as object));
/** Cards in one column on a phone and two where there is room, each keeping its own height. Each goes where there is more room and stays there
 *  when one over it grows; a heading
 *  or a sentence between them keeps the whole width and starts a new pair of columns. */
export function Columns({ children, gap = space.l }: { children: ReactNode; gap?: number }) {
  const { columns } = useWide();
  const tall = useRef(new Map<string, number>()).current, sides = useRef(new Map<string, 0 | 1>()).current;
  const [, again] = useReducer((n: number) => n + 1, 0);
  const all = flat(children), used = new Set<string>();
  const keys = all.map((x, i) => { const k = isValidElement(x) && x.key !== null ? String(x.key) : `at${i}`, own = used.has(k) ? `${k}/${i}` : k; used.add(own); return own; });
  const none = keys.map((k) => tall.get(k) === 0), wide = wholeOnes(all.map(isWhole), none);
  const fit = columns === 2 ? placeCards(keys.map((k) => tall.get(k)), wide, gap, keys.map((k) => sides.get(k))) : null;
  useLayoutEffect(() => { fit?.at.forEach((p, i) => { if (!wide[i] && !none[i]) sides.set(keys[i]!, p.side); }); });
  const measure = (k: string) => (e: LayoutChangeEvent) => { const h = e.nativeEvent.layout.height; const was = tall.get(k); if (was !== undefined && (was === 0) === (h === 0) && Math.abs(was - h) <= 0.5) return; tall.set(k, h); again(); };
  // one row that wraps until every card is measured, then each at its own place, half a gap at each side: the same tree at every width
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', alignContent: 'flex-start', marginHorizontal: -gap / 2, rowGap: gap, height: fit?.height }}>{all.map((x, i) => (
      <InColumn.Provider key={keys[i]} value={columns === 2 && !wide[i]}>
        <View onLayout={measure(keys[i]!)} style={{ width: columns === 2 && !wide[i] ? '50%' : '100%', paddingHorizontal: gap / 2, gap, position: fit || none[i] ? 'absolute' : 'relative', top: fit?.at[i]?.top ?? 0, left: fit?.at[i]?.side ? '50%' : 0 }}>{x}</View>
      </InColumn.Provider>))}</View>);
}
/** Tiles `n` in a row, as tall as their neighbours, in the same tree for every `n`. */
export function Tiles({ children, n, gap = space.m }: { children: ReactNode; n: number; gap?: number }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -gap / 2, rowGap: gap }}>{flat(children).map((x, i) => <View key={i} style={{ width: `${100 / n}%`, paddingHorizontal: gap / 2 }}>{x}</View>)}</View>;
}
/** Equal boxes side by side: `min` is the narrowest one may be. Rows share their height. */
export function Grid({ children, min = 150, gap = space.m }: { children: ReactNode; min?: number; gap?: number }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{flat(children).map((x, i) => <View key={i} style={{ flexGrow: 1, flexBasis: min, minWidth: 0 }}>{x}</View>)}</View>;
}

/** Keeps the place on a scrolled page when the phone folds or opens, and the field somebody types in above the keyboard. Give the answer to a
 *  ScrollView or FlatList; `scrollTo` moves it. */
export function useKeepPlace(scrollTo: (y: number, animated: boolean) => void) {
  const { width } = useWide();
  const moved = usePageMoved();
  const s = useRef({ y: 0, content: 0, view: 0, width, until: 0, was: { y: 0, content: 0, view: 0 } }).current;
  useLayoutEffect(() => {
    if (s.width === width) return;
    s.width = width;
    if (Date.now() > s.until) s.was = { y: s.y, content: s.content, view: s.view };
    const until = Date.now() + 900; // the page settles in a few steps: cards are measured, long lists draw more rows
    s.until = until;
    // once more when it is settled, unless a finger moved it: iOS can leave a list below its new end, and a long list then draws nothing
    const t = setTimeout(() => { if (s.until !== until || s.was.y <= 1 || s.view <= 0) return; const y = samePlace(s.was, s); scrollTo(Math.max(0, y - 1), false); scrollTo(y, false); }, 950);
    return () => clearTimeout(t);
  }, [s, width]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = useRef<HostInstance | null>(null);
  const move = useRef(scrollTo);
  useEffect(() => { move.current = scrollTo; });
  // an iPhone moves the page itself, but on a wide iPhone Duo a long box stayed under the keyboard: look once it is up, and once more when the page stands still
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let timers: Array<ReturnType<typeof setTimeout>> = [];
    const look = (keyboard: number) => {
      const field = TextInput.State.currentlyFocusedInput(), box = page.current;
      if (!field || !box) return;
      field.measureLayout(box, () => box.measureInWindow((_x, top, _w, height) => field.measureInWindow((_fx, y, _fw, tall) => {
        const up = liftFor({ y, height: tall }, { top, bottom: Math.min(top + height, keyboard) });
        if (up > 0) move.current(s.y + up, true);
      })), () => {}); // a field of another page
    };
    const on = Keyboard.addListener('keyboardDidShow', (e) => {
      timers.forEach(clearTimeout);
      if (e.endCoordinates.height > 0) timers = [60, 500].map((ms) => setTimeout(() => look(e.endCoordinates.screenY), ms));
    });
    return () => { on.remove(); timers.forEach(clearTimeout); };
  }, [s]);
  const settle = () => { if (Date.now() < s.until && s.was.y > 1 && s.view > 0) scrollTo(samePlace(s.was, s), false); };
  return {
    scrollEventThrottle: 32,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { s.y = e.nativeEvent.contentOffset.y; moved?.(s.y); },
    onContentSizeChange: (_w: number, h: number) => { s.content = h; settle(); },
    onLayout: (e: LayoutChangeEvent) => { page.current = e.currentTarget as unknown as HostInstance; s.view = e.nativeEvent.layout.height; settle(); },
    onScrollBeginDrag: () => { s.until = 0; }
  };
}
