import { createNavigationContainerRef, StackActions } from '@react-navigation/native';
import { Alert, Linking } from 'react-native';
import { nextMove, outside } from './routing';
import { wantTab } from './tabs';

export const navigationRef = createNavigationContainerRef<{ Portal: undefined; Route: { path: string } }>();
// A list with its record beside it (src/screens/Split.tsx) takes the paths of its own records, so they open there and not on top.
let pane: ((href: string) => boolean) | null = null;
export const takePaths = (f: (href: string) => boolean) => { pane = f; return () => { if (pane === f) pane = null; }; };
/** Open a site path as a native screen (pushed on top of the portal), or an outside address in the phone's own app. */
export function go(href: string): void {
  const o = outside(href);
  if (o) { Linking.openURL(o).catch(() => {}); return; }
  // a page kept for no signal holds no private link (src/kept.ts)
  if (/\/null(?=[/?#]|$)/.test(href)) { Alert.alert('This page needs a signal', 'It opens as soon as the phone reaches us again.'); return; }
  if (pane?.(href)) return;
  if (!navigationRef.isReady()) return;
  if (wantTab(href)) { if (navigationRef.canGoBack()) navigationRef.dispatch(StackActions.popToTop()); return; }
  // `navigate` alone would put the new page in place of the one in front, and Back would skip that one
  const how = nextMove((navigationRef.getRootState()?.routes ?? []).map((r) => (r.params as { path?: string } | undefined)?.path ?? null), href);
  if (how === 'push') navigationRef.dispatch(StackActions.push('Route', { path: href }));
  else if (how === 'replace') navigationRef.dispatch(StackActions.replace('Route', { path: href }));
  else if (how === 'back') navigationRef.goBack();
  else navigationRef.navigate('Route', { path: href });
}
/** The key at the end of a request's link; 'null' on a page kept for no signal, which `go` says in words. */
export const keyOf = (url: string | null): string => url?.split('/').pop() ?? 'null';
export const goBack = () => { if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.goBack(); };

/** A step is done (signed in, password saved): its page gives way to `path`, or to that page when it is the one just under it. */
export function finishTo(path: string): void {
  const under = navigationRef.getRootState()?.routes.at(-2)?.params as { path?: string } | undefined;
  if (under?.path === path) navigationRef.goBack(); else navigationRef.dispatch(StackActions.replace('Route', { path }));
}
/** Signed out: nothing of that person stays open under the next page. */
export const dropAccount = () => { if (navigationRef.isReady() && (navigationRef.getRootState()?.routes ?? []).some((r) => (r.params as { path?: string } | undefined)?.path?.startsWith('/account'))) goStart(); };
/** Back to the tabs. */
export const goStart = () => { if (navigationRef.isReady()) navigationRef.dispatch(StackActions.popToTop()); };
/** More than one page is open over the tabs. */
export const isDeep = () => navigationRef.isReady() && (navigationRef.getRootState()?.routes.length ?? 0) > 2;

// Sign-in and sign-out tell the app shell to read the tokens again (portals appear and go).
const listeners = new Set<() => void>();
export const onAuthChanged = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const authChanged = () => listeners.forEach((f) => f());
