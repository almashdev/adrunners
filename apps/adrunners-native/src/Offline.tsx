import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Icon, useInFront, useSides, useTheme } from './ui';
import { space, type } from './theme';
import { isOffline, onBack, onNet } from './net';
import { api } from './session';
import { savedLine } from '@almash/kit/native-app/saved';
import { SavedLine, useSavedAt, useSavedReload } from '@almash/kit/native-app/saved-files';

/** A thin line while the phone cannot reach the site. It asks again every few seconds and goes away by itself. It ends where iPhone Duo's
 *  side bar begins: the clock stands there. */
export function Offline() {
  const { c } = useTheme();
  const side = useSides();
  const off = useSyncExternalStore(onNet, isOffline, isOffline);
  useEffect(() => { if (!off) return; const t = setInterval(() => { void api.meta(); }, 6000); return () => clearInterval(t); }, [off]);
  const at = useSavedAt();
  if (!off) return <SavedLine />;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, paddingVertical: space.s, paddingHorizontal: space.l, marginLeft: side.left, marginRight: side.right, backgroundColor: c.text }}>
      <Icon name="wifi-off" size={16} color={c.bg} /><Text style={{ color: c.bg, fontSize: type.small, fontWeight: '600', flexShrink: 1 }}>{at ? savedLine(at, undefined, undefined, true) : 'You are offline. We keep trying.'}</Text>
    </View>
  );
}
/** Loads again when the connection comes back, and when the person comes back to this page or tab: what they did on the page over it shows. */
export function useBack(reload: () => void): void {
  const front = useInFront(), focused = useIsFocused();
  const here = front && focused, was = useRef(here), newest = useRef(reload), last = useRef(0);
  useEffect(() => { newest.current = reload; }, [reload]);
  // a lost and a slow signal can both say that it is back: one read is enough
  const again = useCallback(() => { if (Date.now() - last.current > 3000) { last.current = Date.now(); newest.current(); } }, []);
  useEffect(() => onBack(again), [again]);
  useSavedReload(true, again);
  useEffect(() => { if (here && !was.current) newest.current(); was.current = here; }, [here]);
}
