import { Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { radius, space, type } from '../theme';
import { useTheme } from '../ui';
import { useOpen } from './anchors';
import { mapRegion } from './logic';
import type { Block } from './types';

/** A live map: pan, zoom and tap a pin. Apple Maps on iPhone, Google Maps on Android (the key is an owner step, docs/apps/publish.md). */
export function MapBlock({ b }: { b: Extract<Block, { kind: 'map' }> }) {
  const { c, dark } = useTheme();
  const open = useOpen();
  return (
    <View style={{ gap: space.s }}>
      {b.title ? <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>{b.title}</Text> : null}
      <View style={{ height: 320, borderRadius: radius.outer, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
        <MapView style={{ flex: 1 }} initialRegion={mapRegion(b.center, b.zoomKm)} userInterfaceStyle={dark ? 'dark' : 'light'} accessibilityLabel={b.title ?? 'Map'} toolbarEnabled={false} rotateEnabled={false}>
          {b.markers.map((m) => (
            <Marker key={`${m.lat},${m.lng},${m.title}`} coordinate={{ latitude: m.lat, longitude: m.lng }} title={m.title} description={m.detail} pinColor={m.main ? c.ink : c.accent}
              onCalloutPress={m.href ? () => open(m.href!) : undefined} />
          ))}
        </MapView>
      </View>
      {b.credit ? <Text style={{ color: c.text2, fontSize: type.small }}>{b.credit}</Text> : null}
    </View>
  );
}
