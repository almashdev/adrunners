import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { getInitialNotification, getMessaging, getToken, onNotificationOpenedApp, onTokenRefresh, registerDeviceForRemoteMessages } from '@react-native-firebase/messaging';
import { api, platform } from './session';
import { BRAND } from './brand';
import { alertPath } from './alerts';

// Phone alerts: the site sends through Firebase Cloud Messaging on both platforms (@almash/kit/push; iPhone through
// APNs with the key in Firebase), so the app registers its FCM token, never the raw APNs one. The topics and quiet hours
// are the person's notification choices on the server. Started from the kit's scaffold (node_modules/@almash/kit/bin/native-app-scaffold.mjs).
// Nothing is registered before the person says yes here: Android before 13 allows alerts without asking, so the phone's own answer is not enough.
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });

const YES = 'adrunners.alerts';
/** Did the person turn alerts on for this phone, in this app? */
export const alertsOn = async (): Promise<boolean> => (await SecureStore.getItemAsync(YES)) === '1' && (await Notifications.getPermissionsAsync()).granted;
export async function fcmToken(): Promise<string> {
  if (platform === 'ios') await registerDeviceForRemoteMessages(getMessaging());
  return getToken(getMessaging());
}
const device = () => Device.modelName ?? 'Phone';

export async function turnOnAlerts(): Promise<{ ok: boolean; message: string; settings?: boolean }> {
  if (!Device.isDevice) return { ok: false, message: 'Alerts work on a phone, not a simulator.' };
  const cur = await Notifications.getPermissionsAsync();
  const p = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { ok: false, settings: true, message: 'Alerts are off for AdRunners in your phone settings. Turn them on there, then try again.' };
  try {
    const r = await api.pushRegister(await fcmToken(), platform, device());
    if (!r.ok) return { ok: false, message: r.error };
  } catch { return { ok: false, message: 'Your phone did not answer. Check your connection and try again.' }; }
  await SecureStore.setItemAsync(YES, '1');
  await api.pushTest();   // the first alert proves the road works end to end
  return { ok: true, message: 'Alerts are on for this phone. A test alert is on its way.' };
}
let stopRefresh: (() => void) | null = null;
/** Re-register on every start and whenever Firebase rotates the token, so alerts never stop silently. Only after a yes. */
export async function refreshAlerts(): Promise<void> {
  stopRefresh?.(); stopRefresh = null;
  if (!Device.isDevice || !(await alertsOn())) return;
  await api.pushRegister(await fcmToken(), platform, device());
  stopRefresh = onTokenRefresh(getMessaging(), (t) => { void api.pushRegister(t, platform, device()); });
}
/** Stops alerts on this phone. Signing out does it too, so the next person on this phone never sees them. */
export async function turnOffAlerts(): Promise<void> {
  stopRefresh?.(); stopRefresh = null;
  if ((await SecureStore.getItemAsync(YES)) !== '1') return;
  await SecureStore.deleteItemAsync(YES);
  const t = Device.isDevice ? await fcmToken().catch(() => null) : null;
  await api.pushRemove(t);
}
/** A tapped alert opens its page: while the app runs, from the background, or as what started it. */
export function onAlertTap(open: (path: string) => void): () => void {
  let last = '';
  const show = (data: unknown) => { const a = alertPath(data, BRAND.site); if (a && a.key !== last) { last = a.key; open(a.path); } };
  void getInitialNotification(getMessaging()).then((m) => { if (m) show(m.data); }).catch(() => {});
  const a = onNotificationOpenedApp(getMessaging(), (m) => show(m.data));
  const b = Notifications.addNotificationResponseReceivedListener((r) => show(r.notification.request.content.data));
  // the tap that started the app can come before this runs (iOS hands it to the scene): ask for it too
  const first = Notifications.getLastNotificationResponse();
  if (first) { Notifications.clearLastNotificationResponse(); show(first.notification.request.content.data); }
  return () => { a(); b.remove(); };
}
