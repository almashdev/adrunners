import { createNavigationContainerRef } from '@react-navigation/native';
import { Linking } from 'react-native';
import { outside } from './routing';

export const navigationRef = createNavigationContainerRef<{ Portal: undefined; Route: { path: string } }>();
/** Open a site path as a native screen (pushed on top of the portal), or an outside address in the phone's own app. */
export function go(href: string): void {
  const o = outside(href);
  if (o) { Linking.openURL(o).catch(() => {}); return; }
  if (navigationRef.isReady()) navigationRef.navigate('Route', { path: href });
}
export const goBack = () => { if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.goBack(); };

// Sign-in and sign-out tell the app shell to read the tokens again (portals appear and go).
const listeners = new Set<() => void>();
export const onAuthChanged = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const authChanged = () => listeners.forEach((f) => f());
