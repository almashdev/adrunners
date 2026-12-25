import { useEffect, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { Icon, useSides, useTheme } from './ui';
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
/** Loads again when the connection comes back. */
export const useBack = (reload: () => void) => useEffect(() => onBack(reload), [reload]);
