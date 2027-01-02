// The app's frame: one app, several portals (public site, advertiser, partners, staff roles). The person's roles decide which
// portals show (the kit's visiblePortals). A phone gets a tab bar; a tablet or an unfolded phone gets a side bar with the same tabs.
// A tab that was opened stays as it was left. The kit owns the portal types and rules; this draws them in AdRunners' look.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { visiblePortals, type Portal, type PortalTab } from '@almash/kit/native-app/PortalShell';
import { TakenWidth, useWide } from './layout';
import { gained, tabOf } from './shell-logic';
import { LOGO_AD, LOGO_BOX, LOGO_RUNNERS } from './logo';
import { Icon, InFront, Pressy, Row, Sheet, useTheme, type IconName } from './ui';
import { brandInk, HIT, space, tint, type } from './theme';
import { Offline } from './Offline';
import { navigationRef } from './nav';
import { onTab, takeTab } from './tabs';

/** The height of the tab bar on a phone, above the safe area. */
export const TAB_BAR = 64;
export type AppTab = Omit<PortalTab, 'icon'> & { icon?: IconName; /** the site page the tab shows: a link to it switches here */ path?: string };
export type AppPortal = Omit<Portal, 'tabs'> & { tabs: AppTab[]; icon?: IconName };

/** The brand's own logo, the same shapes as the website's header. `size` is its height. */
export function Wordmark({ size = 20 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="AdRunners">
      <Svg width={(size * 32133) / 5036} height={size} viewBox={LOGO_BOX}>{LOGO_AD.map((d) => <Path key={d} d={d} fill={brandInk.logo} fillRule="evenodd" />)}{LOGO_RUNNERS.map((d) => <Path key={d} d={d} fill={c.text} fillRule="evenodd" />)}</Svg>
    </View>
  );
}

export function Shell({ portals, roles, first, onPortal }: { portals: AppPortal[]; roles: string[]; first?: string | null; onPortal?: (id: string) => void }) {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const { width, height } = useWide();
  // a phone on its side is wide but too short for a column of tabs
  const side = width >= 768 && height >= 500, roomy = width >= 1100;
  const shown = visiblePortals(portals as unknown as Portal[], roles) as unknown as AppPortal[];
  const [pid, setPid] = useState(() => (shown.some((p) => p.id === first) ? first! : shown[0]?.id ?? ''));
  const [tids, setTids] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const portal = shown.find((p) => p.id === pid) ?? shown[0];
  const tab = portal ? tabOf(portal, tids[portal.id]) : undefined;
  const pick = (id: string) => { setPid(id); setChoosing(false); onPortal?.(id); };

  // a portal the person just signed in to opens by itself
  const before = useRef(roles);
  useEffect(() => { const g = gained(before.current, roles, portals); before.current = roles; if (g) { setPid(g); onPortal?.(g); } }, [roles]); // eslint-disable-line react-hooks/exhaustive-deps
  // a link or an alert that names a tab (src/tabs.ts): that tab, in the portal in front when it has it
  const jump = useRef(() => {});
  jump.current = () => {
    const to = takeTab();
    const p = to ? [portal, ...shown].find((x) => x?.tabs.some((t) => t.path === to)) : undefined;
    if (p) { pick(p.id); setTids((t) => ({ ...t, [p.id]: p.tabs.find((x) => x.path === to)!.id })); }
  };
  useEffect(() => { jump.current(); return onTab(() => jump.current()); }, []);
  const key = portal && tab ? `${portal.id}/${tab.id}` : '';
  useEffect(() => { if (key) setSeen((s) => (s.includes(key) ? s : [...s, key])); }, [key]);
  // Android's back: from another tab to the first one, then out of the app. A page over the tabs closes first
  const firstTab = portal?.tabs[0]?.id;
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { if (navigationRef.isReady() && navigationRef.canGoBack()) return false; if (!portal || !tab || tab.id === firstTab) return false; setTids((t) => ({ ...t, [portal.id]: firstTab! })); return true; });
    return () => h.remove();
  }, [portal?.id, tab?.id, firstTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = useMemo(() => new Set([...seen, key]), [seen, key]);
  if (!portal || !tab) return null;
  const switcher = shown.length > 1;
  const barWidth = roomy ? 232 : 96;
  const inner = { top: 0, bottom: 0, left: side ? 0 : inset.left, right: inset.right };

  const Tab = ({ t }: { t: AppTab }) => {
    const on = t.id === tab.id;
    return (
      <Pressy role="tab" selected={on} label={t.badge ? `${t.label}, ${t.badge} waiting` : t.label} onPress={() => setTids({ ...tids, [portal.id]: t.id })} style={side ? undefined : { flex: 1, minWidth: 0 }}>
        <View style={side && roomy ? { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48, paddingHorizontal: space.m, borderRadius: 12, backgroundColor: on ? tint(c.ink, 0.12) : 'transparent' } : { alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: side ? 64 : 56 }}>
          <View style={side && roomy ? null : { width: 52, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? tint(c.ink, 0.13) : 'transparent' }}>
            <Icon name={t.icon ?? 'layers'} size={21} color={on ? c.ink : c.text2} stroke={on ? 2.4 : 2} />
            {t.badge ? <View style={{ position: 'absolute', top: -3, left: 28, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bad }}><Text style={{ color: c.bg, fontSize: type.tiny, fontWeight: '700' }}>{t.badge > 99 ? '99+' : t.badge}</Text></View> : null}
          </View>
          <Text numberOfLines={side ? 2 : 1} adjustsFontSizeToFit={!side} minimumFontScale={0.8} maxFontSizeMultiplier={1.3} style={{ color: on ? c.ink : c.text2, fontSize: side && roomy ? type.body - 1 : type.tiny + 0.5, fontWeight: on ? '700' : '600', textAlign: side && roomy ? 'left' : 'center', flexShrink: 1 }}>{t.label}</Text>
        </View>
      </Pressy>
    );
  };
  const Switcher = ({ compact }: { compact?: boolean }) => (
    <Pressy label={`${portal.label}. Change portal`} onPress={() => setChoosing(true)}>
      <View style={{ minHeight: compact ? HIT : 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.m, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
        <Icon name={portal.icon ?? 'layers'} size={16} color={c.ink} /><Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: c.text, fontSize: type.small + 1, fontWeight: '700', flexShrink: 1 }}>{portal.label}</Text><Icon name="chevron-down" size={16} color={c.text2} />
      </View>
    </Pressy>
  );
  return (
    <View style={{ flex: 1, flexDirection: side ? 'row' : 'column', backgroundColor: c.bg }}>
      {side ? (
        <View accessibilityRole="tablist" style={{ width: barWidth + inset.left, paddingLeft: inset.left + (roomy ? space.m : space.xs), paddingRight: roomy ? space.m : space.xs, paddingTop: inset.top + space.l, paddingBottom: inset.bottom + space.m, gap: space.s, borderRightWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <View style={{ alignItems: roomy ? 'flex-start' : 'center', paddingHorizontal: roomy ? space.m : 0, paddingBottom: space.m }}>{roomy ? <Wordmark size={24} /> : <Wordmark size={12} />}</View>
          {switcher && roomy ? <View style={{ paddingBottom: space.s }}><Switcher /></View> : null}
          {portal.tabs.map((t) => <Tab key={t.id} t={t} />)}
          {switcher && !roomy ? <View style={{ marginTop: 'auto' }}><Pressy label={`${portal.label}. Change portal`} onPress={() => setChoosing(true)}><View style={{ alignItems: 'center', gap: 3, minHeight: 56, justifyContent: 'center' }}><Icon name={portal.icon ?? 'layers'} size={20} color={c.ink} /><Text numberOfLines={2} style={{ color: c.ink, fontSize: type.tiny, fontWeight: '700', textAlign: 'center' }}>{portal.label}</Text></View></Pressy></View> : null}
        </View>
      ) : (
        <View style={{ paddingTop: inset.top, paddingLeft: inset.left, paddingRight: inset.right, backgroundColor: c.bg }}>
          <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, paddingHorizontal: space.l }}><Wordmark />{switcher ? <View style={{ flexShrink: 1 }}><Switcher compact /></View> : null}</View>
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, paddingTop: side ? inset.top : 0 }}>
        <Offline />
        <TakenWidth value={side ? barWidth + inset.left : 0}>
          <SafeAreaInsetsContext.Provider value={side ? { ...inner, bottom: inset.bottom } : inner}>
            {portal.tabs.filter((t) => open.has(`${portal.id}/${t.id}`)).map((t) => (
              <View key={`${portal.id}/${t.id}`} style={{ flex: 1, display: t.id === tab.id ? 'flex' : 'none' }}><InFront.Provider value={t.id === tab.id}>{t.render()}</InFront.Provider></View>))}
          </SafeAreaInsetsContext.Provider>
        </TakenWidth>
      </View>
      {side ? null : <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingBottom: Math.max(inset.bottom - 6, 4), paddingTop: 4, paddingLeft: inset.left, paddingRight: inset.right }}>{portal.tabs.map((t) => <Tab key={t.id} t={t} />)}</View>}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Where to?">
        <View>{shown.map((p, i) => <Row key={p.id} title={p.label} icon={p.icon ?? 'layers'} last={i === shown.length - 1} badge={p.id === portal.id ? <Icon name="check" size={20} color={c.ink} stroke={2.6} /> : undefined} onPress={() => pick(p.id)} />)}</View>
      </Sheet>
    </View>
  );
}
