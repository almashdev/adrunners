import { createNavigationContainerRef } from '@react-navigation/native';
import { Linking } from 'react-native';
import { outside } from './routing';

export const navigationRef = createNavigationContainerRef<{ Portal: undefined; Route: { path: string } }>();
// A list with its record beside it (src/screens/Split.tsx) takes the paths of its own records, so they open there and not on top.
let pane: ((href: string) => boolean) | null = null;
export const takePaths = (f: (href: string) => boolean) => { pane = f; return () => { if (pane === f) pane = null; }; };
/** Open a site path as a native screen (pushed on top of the portal), or an outside address in the phone's own app. */
export function go(href: string): void {
  const o = outside(href);
  if (o) { Linking.openURL(o).catch(() => {}); return; }
  if (pane?.(href)) return;
  if (navigationRef.isReady()) navigationRef.navigate('Route', { path: href });
}
export const goBack = () => { if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.goBack(); };

// Sign-in and sign-out tell the app shell to read the tokens again (portals appear and go).
const listeners = new Set<() => void>();
export const onAuthChanged = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const authChanged = () => listeners.forEach((f) => f());
