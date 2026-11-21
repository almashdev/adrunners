import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { ThemeProvider, useTheme, Screen, H1, Button, Skeleton } from './src/ui';
import { api, getToken, setToken, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { SignIn } from './src/screens/SignIn';
import { Bookings } from './src/screens/Bookings';
import { Booking } from './src/screens/Booking';
import { Updates } from './src/screens/Updates';
import { Settings } from './src/screens/Settings';
import { TermsGate } from './src/screens/TermsGate';

type TabList = { Slots: undefined; Updates: undefined; Settings: undefined };
type Stack = { Tabs: NavigatorScreenParams<TabList> | undefined; Booking: { number: string } };
const S = createNativeStackNavigator<Stack>();
const T = createBottomTabNavigator<TabList>();
// Links from emails and texts (universal links and app links on adrunners.ca) open the matching screen.
const linking: LinkingOptions<Stack> = { prefixes: ['https://adrunners.ca', 'adrunners://', Linking.createURL('/')], config: { screens: { Booking: 'account/bookings/:number', Tabs: { screens: { Slots: 'account', Updates: 'account/updates', Settings: 'account/settings' } } } } };

function Main({ signedOut }: { signedOut: () => void }) {
  const { c } = useTheme();
  const base = c.bg === '#0F1519' ? DarkTheme : DefaultTheme;
  return (
    <NavigationContainer linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator>
        <S.Screen name="Tabs" options={{ headerShown: false }}>{({ navigation }) => (
          <T.Navigator screenOptions={{ tabBarActiveTintColor: c.ink, tabBarLabelStyle: { fontSize: 12 } }}>
            <T.Screen name="Slots" options={{ title: 'Your slots' }}>{() => <Bookings open={(number) => navigation.navigate('Booking', { number })} />}</T.Screen>
            <T.Screen name="Updates" options={{ title: 'Updates' }} component={Updates} />
            <T.Screen name="Settings" options={{ title: 'Settings' }}>{() => <Settings signedOut={signedOut} />}</T.Screen>
          </T.Navigator>
        )}</S.Screen>
        <S.Screen name="Booking" options={{ title: 'Slot' }}>{({ route }) => <Booking number={route.params.number} />}</S.Screen>
      </S.Navigator>
      <TermsGate />
    </NavigationContainer>
  );
}

function Root() {
  const [state, setState] = useState<'loading' | 'out' | 'locked' | 'in' | 'update'>('loading');
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if (!(await getToken())) return setState('out');
    if (!(await unlock())) return setState('locked');
    const me = await api.me();
    if (!me.ok && me.code === 'auth') { await setToken(null); return setState('out'); }
    setState('in'); refreshAlerts().catch(() => {});
  }, []);
  useEffect(() => { Promise.resolve().then(check); }, [check]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on
  useEffect(() => {
    if (state !== 'in') return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state]);
  if (state === 'loading') return <Screen><Skeleton rows={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update AdRunners</H1><Button title="Open the store" onPress={() => Linking.openURL('https://adrunners.ca/app')} /></Screen>;
  if (state === 'out') return <SignIn onDone={check} />;
  if (state === 'locked') return <Screen><H1>AdRunners is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <Main signedOut={() => setState('out')} />;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider><StatusBar style="auto" /><Root /></ThemeProvider></SafeAreaProvider>;
}
