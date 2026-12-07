import { createContext, useContext, type RefObject } from 'react';
import type { ScrollView } from 'react-native';
import { go } from '../nav';
import { isHere, splitHref } from './logic';

// A link with "#section" scrolls the open page to that section (the site's in-page links); any other link opens a screen.
export interface Anchors { path: string; scroll: RefObject<ScrollView | null>; ys: Map<string, number> }
export const AnchorCtx = createContext<Anchors | null>(null);

export function scrollToAnchor(a: Anchors, id: string): boolean {
  const y = a.ys.get(id);
  if (y === undefined) return false;
  a.scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  return true;
}
/** The handler every block uses for a link. */
export function useOpen(): (href: string) => void {
  const a = useContext(AnchorCtx);
  return (href) => {
    if (a && isHere(href, a.path)) { scrollToAnchor(a, splitHref(href).id); return; }
    go(href);
  };
}
