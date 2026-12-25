import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Icon, useInFront, useSides, useTheme } from './ui';
import { space, type } from './theme';
import { isOffline, onBack, onNet } from './net';
import { api } from './session';

/** A thin line while the phone cannot reach the site. It asks again every few seconds and goes away by itself. */
export function Offline() {
  const { c } = useTheme();
  const side = useSides();
  const off = useSyncExternalStore(onNet, isOffline, isOffline);
  useEffect(() => { if (!off) return; const t = setInterval(() => { void api.meta(); }, 6000); return () => clearInterval(t); }, [off]);
  if (!off) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, paddingVertical: space.s, paddingLeft: space.l + side.left, paddingRight: space.l + side.right, backgroundColor: c.text }}>
      <Icon name="wifi-off" size={16} color={c.bg} /><Text style={{ color: c.bg, fontSize: type.small, fontWeight: '600', flexShrink: 1 }}>You are offline. We keep trying.</Text>
    </View>
  );
}
/** Loads again when the connection comes back, and when the person comes back to this page or tab: what they did on the page over it shows. */
export function useBack(reload: () => void): void {
  useEffect(() => onBack(reload), [reload]);
  const front = useInFront(), focused = useIsFocused();
  const here = front && focused, was = useRef(here), newest = useRef(reload);
  useEffect(() => { newest.current = reload; }, [reload]);
  useEffect(() => { if (here && !was.current) newest.current(); was.current = here; }, [here]);
}
