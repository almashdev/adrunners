import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { BRAND } from './src/brand';
import { adrunnersTheme } from './src/theme';
import { Button, Empty, IconButton, P, Screen, Sheet, Skeleton, ThemeProvider, useTheme, type IconName } from './src/ui';
import { api, BUILD, getToken, lastPortal, onSessionEnded, sendSignOuts, setToken, unlock } from './src/session';
import { onAlertTap, refreshAlerts } from './src/push';
import { gate, tooOld } from './src/gate';
import { reportCrash } from './src/crash';
import { statePath } from './src/routing';
import { go, navigationRef, onAuthChanged } from './src/nav';
import { buildPortals } from './src/portals';
import { ErrorBoundary } from './src/ErrorBoundary';
import { Offline } from './src/Offline';
import { Shell, Wordmark } from './src/Shell';
import { RouteView } from './src/screens/RouteView';
import { TermsGate } from './src/screens/TermsGate';
import { staffRoles } from './src/screens/staff/portal';
import { partnerRoles } from './src/screens/partner/portal';
import { openStore } from './src/store-link';

type Stack = { Portal: undefined; Route: { path: string } };
const S = createNativeStackNavigator<Stack>();
// Links from emails, texts and the web (universal links and app links) open the matching native screen for any site path.
const linking: LinkingOptions<Stack> = {
  prefixes: [BRAND.site, `${BRAND.scheme}://`, Linking.createURL('/')],
  getStateFromPath: (p) => { const path = statePath(p); return path === null ? undefined : ({ routes: [{ name: 'Portal' }, { name: 'Route', params: { path } }] } as never); },
  getPathFromState: () => '/'
};

function Main({ roles, first, signedOut }: { roles: string[]; first: string | null; signedOut: () => void }) {
  const { c, dark } = useTheme();
  const base = dark ? DarkTheme : DefaultTheme;
  useEffect(() => onAlertTap(go), []);
  return (
    <NavigationContainer ref={navigationRef} linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.bg, text: c.text, border: c.line } }}>
      <S.Navigator screenOptions={{ headerShadowVisible: false, headerStyle: { backgroundColor: c.bg }, headerTintColor: c.ink, headerBackButtonDisplayMode: 'minimal' }}>
        <S.Screen name="Portal" options={{ headerShown: false, title: 'Back' }}>{() => <ErrorBoundary onError={reportCrash}><Shell portals={buildPortals(signedOut, { advertiser: roles.includes('advertiser') })} roles={roles} first={first} onPortal={(id) => { void lastPortal.set(id); }} /></ErrorBoundary>}</S.Screen>
        <S.Screen name="Route" options={({ navigation }) => ({ title: '', headerRight: navigation.getState().routes.length > 3 ? () => <IconButton icon="house" label="Back to the start" color={c.ink} onPress={() => navigation.popToTop()} /> : undefined })}>
          {({ route }) => <ErrorBoundary key={route.params.path} onError={reportCrash}><Offline /><RouteView path={route.params.path} /></ErrorBoundary>}
        </S.Screen>
      </S.Navigator>
      {roles.includes('advertiser') ? <TermsGate /> : null}
    </NavigationContainer>
  );
}

/** A full screen that asks for one thing: update, unlock. */
function Stop({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action: string; onAction: () => void }) {
  const inset = useSafeAreaInsets();
  return <View style={{ flex: 1, paddingTop: inset.top }}><Screen><View style={{ alignItems: 'center', paddingTop: 48 }}><Wordmark size={28} /></View><Empty icon={icon} title={title} body={body} action={action} onAction={onAction} /></Screen></View>;
}

function Root() {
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
  useEffect(() => { Promise.resolve().then(start); return onAuthChanged(() => { void read(); }); }, [start, read]);
  useEffect(() => { onSessionEnded(() => { setNotice(true); void read(); }); }, [read]);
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
  return <SafeAreaProvider><ThemeProvider theme={adrunnersTheme}><StatusBar style="auto" /><ErrorBoundary onError={reportCrash}><Root /></ErrorBoundary></ThemeProvider></SafeAreaProvider>;
}
