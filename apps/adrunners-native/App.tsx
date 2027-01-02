import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { getInitialNotification, getMessaging, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { BarFrame, BarProvider } from '@almash/kit/native-app/bar';
import { UploadTray } from '@almash/kit/native-app/upload-parts';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { useAlertTaps, useGlance, useQuickActions } from '@almash/kit/native-app/useGlance';
import { BRAND } from './src/brand';
import { WindowEdges } from './src/layout';
import { adrunnersTheme } from './src/theme';
import { Button, Empty, P, Screen, Sheet, Skeleton, ThemeProvider, useTheme, type IconName } from './src/ui';
import { api, BUILD, getToken, lastPortal, onSessionEnded, sendSignOuts, setToken, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { glance } from './src/glance';
import { QUICK } from './src/quick';
import { gate, tooOld } from './src/gate';
import { statePath } from './src/routing';
import { dropAccount, go, navigationRef, onAuthChanged } from './src/nav';
import { setTabs, wantTab } from './src/tabs';
import { visiblePortals, type Portal } from '@almash/kit/native-app/PortalShell';
import { useBar } from './src/bar';
import { PageTop } from './src/page-top';
import { buildPortals } from './src/portals';
import { Offline } from './src/Offline';
import { Shell, TAB_BAR, Wordmark, type AppTab } from './src/Shell';
import { RouteView } from './src/screens/RouteView';
import { TermsGate } from './src/screens/TermsGate';
import { staffRoles } from './src/screens/staff/portal';
import { partnerRoles } from './src/screens/partner/portal';
import { uploads, usePhone } from './src/uploads';
import { openStore } from './src/store-link';

type Stack = { Portal: undefined; Route: { path: string } };
const S = createNativeStackNavigator<Stack>();
// Links from emails, texts and the web (universal links and app links) open the matching native screen for any site path.
const linking: LinkingOptions<Stack> = {
  prefixes: [BRAND.site, `${BRAND.scheme}://`, Linking.createURL('/')],
  getStateFromPath: (p) => { const path = statePath(p); return path === null ? undefined : path === '/' || wantTab(path) ? ({ routes: [{ name: 'Portal' }] } as never) : ({ routes: [{ name: 'Portal' }, { name: 'Route', params: { path } }] } as never); },
  getPathFromState: () => '/'
};

// both stay the same value between draws
const taps = { initial: () => getInitialNotification(getMessaging()), opened: (l: (m: { data?: Record<string, unknown> }) => void) => onNotificationOpenedApp(getMessaging(), l) };

function Main({ roles, first, signedOut }: { roles: string[]; first: string | null; signedOut: () => void }) {
  const { c, dark } = useTheme();
  const base = dark ? DarkTheme : DefaultTheme;
  const [ready, setReady] = useState(false);
  const bar = useBar(roles);
  const portals = buildPortals(signedOut, { advertiser: roles.includes('advertiser') });
  // before the container reads the link that opened the app, which may name a tab
  setTabs(visiblePortals(portals as unknown as Portal[], roles).flatMap((p) => p.tabs.flatMap((t) => (t as AppTab).path ?? [])));
  // a tapped alert and a pick from the icon's menu open their page once a page can open, also when they started the app
  useAlertTaps(Notifications, taps, go, ready);
  useQuickActions(QuickActions, QUICK, roles, go, ready);
  return (
    <BarProvider bar={bar}>
    <NavigationContainer ref={navigationRef} onReady={() => setReady(true)} linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.bg, text: c.text, border: c.line } }}>
      <S.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>} screenOptions={{ headerShown: false }}>
        <S.Screen name="Portal" options={{ title: 'Back' }}>{() => <Shell portals={portals} roles={roles} first={first} onPortal={(id) => { void lastPortal.set(id); }} />}</S.Screen>
        <S.Screen name="Route">
          {({ route }) => <BarFrame at={{ path: route.params.path }}><PageTop><Offline /><RouteView path={route.params.path} /></PageTop></BarFrame>}
        </S.Screen>
      </S.Navigator>
      {roles.includes('advertiser') ? <TermsGate /> : null}
    </NavigationContainer>
    </BarProvider>
  );
}

/** A full screen that asks for one thing: update, unlock. */
function Stop({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action: string; onAction: () => void }) {
  const inset = useSafeAreaInsets();
  return <View style={{ flex: 1, paddingTop: inset.top }}><Screen><View style={{ alignItems: 'center', paddingTop: 48 }}><Wordmark size={28} /></View><Empty icon={icon} title={title} body={body} action={action} onAction={onAction} /></Screen></View>;
}

function Root() {
  const phone = usePhone();
  const [state, setState] = useState<'loading' | 'locked' | 'ready'>('loading');
  const [roles, setRoles] = useState<string[]>(['public']);
  const [first, setFirst] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const old = useSyncExternalStore(gate.on, gate.get, gate.get);
  const inset = useSafeAreaInsets();
  const { c } = useTheme();
  const read = useCallback(async () => {
    sendSignOuts().catch(() => {});
    const token = await getToken();
    let advertiser = false;
    if (token) {
      const me = await api.me();
      if (!me.ok && me.code === 'auth') await setToken(null); else advertiser = true; // offline keeps the person signed in
    }
    const [staff, partner] = await Promise.all([staffRoles(), partnerRoles()]);
    setRoles((was) => { const now = ['public', ...(advertiser ? ['advertiser'] : []), ...staff, ...partner]; return now.join() === was.join() ? was : now; });
    if (advertiser) refreshAlerts().catch(() => {});
  }, []);
  const start = useCallback(async () => {
    // the smallest build the site still serves; a slow or missing answer never holds the app back
    void api.meta().then((m) => { if (m.ok && tooOld(m.data.min_build, BUILD)) gate.set(true); });
    if (!(await unlock())) return setState('locked');
    const [portal] = await Promise.all([lastPortal.get(), read()]);
    setFirst((was) => was ?? portal);
    setState('ready');
  }, [read]);
  const shown = useRef(state);
  useEffect(() => { shown.current = state; }, [state]);
  // an alert can start the app behind the Lock Screen (it renews the widget): Face ID and the keychain wait for the front
  useEffect(() => {
    const where = () => AppState.currentState;
    if (where() !== 'background') { Promise.resolve().then(start); return; }
    let done = false;
    const front = () => { if (!done) { done = true; void start(); } };
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') front(); });
    // it can come to the front between the first look and the listener
    if (where() === 'active') front();
    return () => { done = true; s.remove(); };
  }, [start]);
  // another sign-in or private link on this phone: the widget and the card are that person's
  useEffect(() => onAuthChanged(() => { void read(); void glance.run(true); }), [read]);
  useGlance(glance, roles.join(), state === 'ready');
  useEffect(() => { onSessionEnded(() => { dropAccount(); setNotice(true); void read(); }); }, [read]);
  // coming back after more than a minute away asks for Face ID or fingerprint again, when it is on (the Face ID sheet itself makes the app inactive for a moment)
  useEffect(() => {
    let left = 0;
    const s = AppState.addEventListener('change', (a) => {
      if (a === 'background') left = Date.now();
      if (a === 'active' && left && Date.now() - left > 60_000 && shown.current === 'ready') { left = 0; setState('locked'); void unlock().then((ok) => { if (ok) setState('ready'); }); }
    });
    return () => s.remove();
  }, []);
  if (old) return <Stop icon="download" title={`Update ${BRAND.name}`} body="This version is too old to talk to our site safely. The new one takes a minute." action="Open the store" onAction={openStore} />;
  if (state === 'loading') return <View style={{ flex: 1, paddingTop: inset.top, backgroundColor: c.bg }}><Screen><Wordmark /><Skeleton lines={2} height={30} /><Skeleton cards={3} /></Screen></View>;
  return (
    <View style={{ flex: 1 }}>
      <Main roles={roles} first={first} signedOut={() => { void setToken(null).then(read); }} />
      <UploadTray box={uploads} user={phone} open={go} bottom={TAB_BAR} />
      {state === 'locked' ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg }}><Stop icon="lock" title={`${BRAND.name} is locked`} body="Unlock with Face ID, your fingerprint or your phone's passcode." action="Unlock" onAction={() => { void unlock().then((ok) => { if (ok) { setState('ready'); void read(); } }); }} /></View> : null}
      {notice ? <Ended onClose={() => setNotice(false)} /> : null}
    </View>
  );
}
/** Said once when a session ends by itself, so a missing tab is not a puzzle. */
function Ended({ onClose }: { onClose: () => void }) {
  return <Sheet open onClose={onClose} title="You were signed out"><P>Your session on this phone ended. Sign in again to see your slots.</P><Button title="Sign in" icon="log-in" onPress={() => { onClose(); go('/sign-in'); }} /></Sheet>;
}

export default function App() {
  return <SafeAreaProvider><WindowEdges><ThemeProvider theme={adrunnersTheme}><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></WindowEdges></SafeAreaProvider>;
}
