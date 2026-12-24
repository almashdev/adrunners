import { Children, createContext, Fragment, isValidElement, useContext, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { HingeProvider } from '@almash/kit/native-app/Layout';
import { widthClass, type WidthClass } from '@almash/kit/native-app/layout';
import { space } from './theme';

// Phones, tablets, split view and folding phones. The kit owns the width classes (768 and 1100, as the website) and the hinge;
// here a screen learns how wide its own part of the window is (the tablet side bar takes some), and gets columns to use it.
const TakenCtx = createContext(0);
/** Inside a column there is no room for more columns. */
const InColumn = createContext(false);
/** The shell says how much of the window its side bar takes. */
export const TakenWidth = TakenCtx.Provider;

export function useWide(): { width: number; height: number; cls: WidthClass; columns: 1 | 2; max: number | undefined } {
  const { width: w, height } = useWindowDimensions();
  const width = w - useContext(TakenCtx);
  // two columns want about 340 points each; the window's class still decides the most a page grows to
  const cls = widthClass(w), narrow = useContext(InColumn);
  return { width, height, cls, columns: width >= 720 && !narrow ? 2 : 1, max: cls === 'compact' ? undefined : cls === 'medium' ? 760 : 1080 };
}

/** Two or three buttons beside each other, each as wide as the next; one under the other when there is no room. */
export function Pair({ children }: { children: ReactNode }) {
  const all = flat(children);
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{all.map((x, i) => <View key={i} style={{ flexGrow: 1, flexBasis: all.length > 2 ? 96 : 120, minWidth: 0 }}>{x}</View>)}</View>;
}

/** The children of a list, with fragments opened and nothing where a condition was false. */
export function flat(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((x) => (isValidElement<{ children?: ReactNode }>(x) && x.type === Fragment ? flat(x.props.children) : [x]));
}
/** What keeps the whole width between cards in columns: headings, sentences, notes, search, lists with columns of their own. */
const WHOLE = new WeakSet<object>([View]);
export const whole = <T extends object>(...parts: T[]) => parts.forEach((x) => WHOLE.add(x));
const isWhole = (x: ReactNode) => !isValidElement(x) || (typeof x.type !== 'string' && WHOLE.has(x.type as unknown as object));
/** Cards in one column on a phone and two on a tablet, each keeping its own height. The first goes left, the second right; a heading
 *  or a sentence between them keeps the whole width and starts a new pair of columns. */
export function Columns({ children, gap = space.l }: { children: ReactNode; gap?: number }) {
  const { columns } = useWide();
  const all = flat(children);
  if (columns === 1 || all.length < 2) return <View style={{ gap }}>{all}</View>;
  const runs: ReactNode[][] = [];
  let open = false;
  for (const x of all) { if (isWhole(x)) { runs.push([x]); open = false; } else if (open) runs[runs.length - 1]!.push(x); else { runs.push([x]); open = true; } }
  return (
    <View style={{ gap }}>{runs.map((run, r) => (run.length < 2 ? run[0] : (
      <InColumn.Provider key={r} value><View style={{ flexDirection: 'row', gap, alignItems: 'flex-start' }}>{[0, 1].map((k) => <View key={k} style={{ flex: 1, minWidth: 0, gap }}>{run.filter((_, i) => i % 2 === k)}</View>)}</View></InColumn.Provider>)))}</View>);
}
/** Equal boxes side by side: `min` is the narrowest one may be. Rows share their height. */
export function Grid({ children, min = 150, gap = space.m }: { children: ReactNode; min?: number; gap?: number }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{flat(children).map((x, i) => <View key={i} style={{ flexGrow: 1, flexBasis: min, minWidth: 0 }}>{x}</View>)}</View>;
}
export { HingeProvider };
