import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { PortalShell } from '@almash/kit/native-app/PortalShell';
import { BRAND, siteUrl } from './src/brand';
import { adrunnersTheme } from './src/theme';
import { ThemeProvider, useTheme, Screen, H1, Button, Skeleton } from './src/ui';
import { api, getToken, setToken, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { navigationRef, onAuthChanged } from './src/nav';
import { buildPortals } from './src/portals';
import { RouteView } from './src/screens/RouteView';
import { TermsGate } from './src/screens/TermsGate';
import { staffRoles } from './src/screens/staff/portal';
import { partnerRoles } from './src/screens/partner/portal';

type Stack = { Portal: undefined; Route: { path: string } };
const S = createNativeStackNavigator<Stack>();
// Links from emails, texts and the web (universal links and app links) open the matching native screen for any site path.
const linking: LinkingOptions<Stack> = {
  prefixes: [BRAND.site, `${BRAND.scheme}://`, Linking.createURL('/')],
  getStateFromPath: (p) => { const path = p.split('#')[0] || '/'; if (path === '/app/staff-callback') return undefined; // the staff sign-in return: src/screens/staff/session.ts
    return path === '/' || path.startsWith('/?') ? undefined : ({ routes: [{ name: 'Portal' }, { name: 'Route', params: { path } }] } as never); },
  getPathFromState: () => '/'
};

function Main({ roles, advertiser, signedOut }: { roles: string[]; advertiser: boolean; signedOut: () => void }) {
  const { c } = useTheme();
  const base = c.bg === adrunnersTheme.dark.bg ? DarkTheme : DefaultTheme;
  return (
    <NavigationContainer ref={navigationRef} linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>}>
        <S.Screen name="Portal" options={{ headerShown: false }}>{() => <PortalShell portals={buildPortals(signedOut, { advertiser })} roles={roles} />}</S.Screen>
        <S.Screen name="Route" options={{ title: '' }}>{({ route }) => <RouteView path={route.params.path} />}</S.Screen>
      </S.Navigator>
      {advertiser ? <TermsGate /> : null}
    </NavigationContainer>
  );
}

function Root() {
  const [state, setState] = useState<'loading' | 'locked' | 'ready' | 'update'>('loading');
  const [roles, setRoles] = useState<string[]>(['public']);
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    const token = await getToken();
    if (token && !(await unlock())) return setState('locked');
    let advertiser = false;
    if (token) {
      const me = await api.me();
      if (!me.ok && me.code === 'auth') await setToken(null); else advertiser = true;
    }
    setRoles(['public', ...(advertiser ? ['advertiser'] : []), ...(await staffRoles()), ...(await partnerRoles())]);
    setState('ready');
    if (advertiser) refreshAlerts().catch(() => {});
  }, []);
  useEffect(() => { Promise.resolve().then(check); return onAuthChanged(() => { check(); }); }, [check]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on
  useEffect(() => {
    if (state !== 'ready') return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state]);
  if (state === 'loading') return <Screen><Skeleton rows={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update {BRAND.name}</H1><Button title="Open the store" onPress={() => Linking.openURL(siteUrl('/app'))} /></Screen>;
  if (state === 'locked') return <Screen><H1>{BRAND.name} is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <Main roles={roles} advertiser={roles.includes('advertiser')} signedOut={() => { setToken(null).then(check); }} />;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider theme={adrunnersTheme}><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
