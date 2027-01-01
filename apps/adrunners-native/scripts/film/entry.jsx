// The films' way in (app-films.yml): the real app, led by drive.mjs on the same Mac. The workflow makes this the app's entry in its own copy and puts the
// kit's hands (assets/sim-touch/touch.ts) beside it. No store build has either: package.json main stays index.ts.
import { onTouch, press, stroll, typeIn } from './touch';
import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, useWindowDimensions, View } from 'react-native';
import { registerRootComponent, requireNativeModule } from 'expo';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from '../../App';
import { glance } from '../../src/glance';
import { go, goBack, navigationRef } from '../../src/nav';

const DRIVER = 'http://localhost:3499', KEYS = ['adrunners.token', 'adrunners.staff.token', 'adrunners.staff.role', 'adrunners.investor', 'adrunners.referral', 'adrunners.distributor', 'adrunners.printer', 'adrunners.portal'];
const real = globalThis.fetch, errors = []; let busy = 0;
globalThis.fetch = async (...a) => { busy++; try { return await real(...a); } finally { busy--; } };
const said = console.error; console.error = (...a) => { errors.push(a.map(String).join(' ').slice(0, 600)); said(...a); };
startErrorReports({ url: `${DRIVER}/error`, version: 'film' });
// a Simulator has no camera: it answers one drawn photo from the Mac, and all that follows is the app's own
const picker = requireNativeModule('ExponentImagePicker');
picker.requestCameraPermissionsAsync = async () => ({ granted: true, status: 'granted', canAskAgain: true, expires: 'never' });
picker.launchCameraAsync = async () => {
  const uri = `${FileSystem.cacheDirectory}film-${Date.now()}.jpg`; await FileSystem.downloadAsync(`${DRIVER}/photo.jpg`, uri);
  return { canceled: false, assets: [{ uri, width: 900, height: 1200, type: 'image', mimeType: 'image/jpeg', fileName: 'door.jpg' }] };
};
let dot = () => {};
/** Back at the top of a page is the phone's own button, which no script inside the app can press: the page goes back by itself, with the dot on that button. */
async function back() { dot(36, 84); await wait(250); if (!navigationRef.canGoBack()) return 'nothing to go back to'; goBack(); return ''; }
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** Where a finger lands, so a person sees what is pressed. */
function Dot() {
  const [at, setAt] = useState(null), v = useRef(new Animated.Value(0)).current;
  useEffect(() => { dot = (x, y) => { setAt({ x, y }); v.setValue(1); Animated.timing(v, { toValue: 0, duration: 700, useNativeDriver: true }).start(); }; onTouch((x, y) => dot(x, y)); }, [v]);
  return at ? <Animated.View style={{ position: 'absolute', left: at.x - 22, top: at.y - 22, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(110,110,110,0.45)', opacity: v }} /> : null;
}
function Film() {
  const { height } = useWindowDimensions(), high = useRef(height); high.current = height;
  useEffect(() => {
    let last = 0, answer = null;
    void (async () => {
      for (;;) {
        try {
          const c = await (await real(`${DRIVER}/poll`, { method: 'POST', body: JSON.stringify({ done: last, answer, busy, errors: errors.splice(0) }) })).json();
          if (c && c.id !== last) {
            answer = '';
            if (c.keys) { for (const k of KEYS) await SecureStore.deleteItemAsync(k); for (const [k, x] of Object.entries(c.keys)) await SecureStore.setItemAsync(k, x, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }); }
            if (c.path) go(c.path);
            if (c.back) answer = await back();
            if (c.press) answer = await press(c.press, high.current);
            if (c.field) { answer = await typeIn(c.field, c.text, high.current); await wait(500); Keyboard.dismiss(); await wait(500); }
            if (c.read) await stroll(high.current, c.read);
            await wait(250); last = c.id;
          }
        } catch (e) { errors.push(`film: ${String(e)}`); await wait(500); }
        await wait(120);
      }
    })();
  }, []);
  return <View style={{ flex: 1 }}><App /><View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none"><Dot /></View></View>;
}
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));
registerRootComponent(Film);
