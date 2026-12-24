// The phone side of the distributor's routes: camera, place, the photos kept on the phone, and files read with the private
// link in a header (never in an address, so it stays out of logs).
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import { BRAND } from '../../brand';
import { fcmToken } from '../../push';
import { platform } from '../../session';
import type { RoutesPage } from './api';
import { createQueue, sentOf, type Sent, type Waiting } from './route-queue';
import { partnerApi } from './session';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const base = extra.apiBase ?? `${BRAND.site}/api/m/v1`;
const DIR = `${FileSystem.documentDirectory ?? ''}routes/`, LIST = `${DIR}waiting.json`;
const headers = (token: string): Record<string, string> => ({ accept: 'application/json', [BRAND.buildHeader]: String(extra.build ?? 1), 'x-partner-link': token });

export const queue = createQueue({
  read: async () => ((await FileSystem.getInfoAsync(LIST)).exists ? FileSystem.readAsStringAsync(LIST) : null),
  write: async (s) => { await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }); await FileSystem.writeAsStringAsync(LIST, s); },
  remove: (uri) => FileSystem.deleteAsync(uri, { idempotent: true })
});

// The last page read, so the routes open with no signal. Kept under a hash of the link: another person's link never reads it.
const PAGE = `${DIR}page.json`, hashOf = (token: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token);
export async function savePage(token: string, page: RoutesPage): Promise<void> {
  try { await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }); await FileSystem.writeAsStringAsync(PAGE, JSON.stringify({ of: await hashOf(token), page })); } catch { /* the page still works, only not offline */ }
}
export async function savedPage(token: string): Promise<RoutesPage | null> {
  try { const o = JSON.parse(await FileSystem.readAsStringAsync(PAGE)) as { of: string; page: RoutesPage }; return o.of === (await hashOf(token)) ? o.page : null; } catch { return null; }
}
export const forgetPage = () => FileSystem.deleteAsync(PAGE, { idempotent: true }).catch(() => undefined);

/** Where the phone is, when it says so within a few seconds. Never blocks the work: no answer is an empty place. */
export async function place(): Promise<Record<string, string>> {
  try {
    const p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted) return {};
    const late = new Promise<null>((done) => setTimeout(() => done(null), 5000));
    const at = (await Location.getLastKnownPositionAsync({ maxAge: 20_000, requiredAccuracy: 50 })) ?? (await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), late]));
    if (!at) return {};
    return { lat: at.coords.latitude.toFixed(6), lng: at.coords.longitude.toFixed(6), ...(at.coords.accuracy === null ? {} : { accuracy: String(Math.round(at.coords.accuracy)) }) };
  } catch { return {}; }
}

/** One photo from the camera, kept on the phone until it is sent. False when the person closed the camera. Throws plain words. */
export async function takePhoto(route: string): Promise<boolean> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Allow the camera in your phone settings to take route photos.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.4, exif: false });
  const a = r.assets?.[0];
  if (r.canceled || !a) return false;
  const id = Crypto.randomUUID(), taken_at = new Date().toISOString(), uri = `${DIR}${id}.jpg`;
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
  await FileSystem.copyAsync({ from: a.uri, to: uri });
  await FileSystem.deleteAsync(a.uri, { idempotent: true }).catch(() => undefined);
  await queue.add({ id, route, at: Date.now(), kind: 'photo', uri, fields: { taken_at, ...(await place()) } });
  return true;
}
export async function addProblem(route: string, kind: string, note: string): Promise<void> {
  await queue.add({ id: Crypto.randomUUID(), route, at: Date.now(), kind: 'problem', fields: { kind, note, ...(await place()) } });
}

/** One try to send one waiting item. */
export async function send(token: string, w: Waiting): Promise<Sent> {
  if (w.kind === 'problem') {
    const r = await partnerApi.routeStep(token, { what: 'problem', id: w.route, item: w.id, ...w.fields });
    return r.ok ? { done: true } : r.code === 'offline' || r.code === 'rate' ? { later: true } : sentOf(400, r.error);
  }
  if (!(await FileSystem.getInfoAsync(w.uri!)).exists) return { refused: 'This photo is not on the phone any more.' };
  const body = new FormData();
  for (const [k, v] of Object.entries(w.fields)) body.append(k, v);
  body.append('file', { uri: w.uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
  try {
    const r = await fetch(`${base}/partner/routes/photo?route=${encodeURIComponent(w.route)}&id=${encodeURIComponent(w.id)}`, { method: 'POST', headers: headers(token), body });
    const j = (await r.json().catch(() => null)) as { error?: string } | null;
    return sentOf(r.status, j?.error);
  } catch { return { later: true }; }
}

/** One sent photo as an image source (the small copy). */
export const photoSource = (token: string, id: string) => ({ uri: `${base}/partner/routes/photo/${id}/file?s=1`, headers: headers(token) });
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };
/** The route's map in the phone's own viewer. The words to show on failure, or null. */
export async function openMap(token: string, id: string, type: string): Promise<string | null> {
  if (!FileSystem.cacheDirectory) return 'Opening files is not available in this build.';
  const r = await FileSystem.downloadAsync(`${base}/partner/routes/${id}/map`, `${FileSystem.cacheDirectory}route-map.${EXT[type] ?? 'jpg'}`, { headers: headers(token) }).catch(() => null);
  if (!r) return 'No connection. Check your signal and try again.';
  if (r.status !== 200) return 'The map could not be opened. Try again.';
  if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open the map from here.';
  await Sharing.shareAsync(r.uri, { mimeType: type, dialogTitle: 'Open the map' });
  return null;
}

/** Phone alerts for a distributor: a new, changed, coming or sent back route. */
export async function routeAlerts(token: string): Promise<{ ok: boolean; message: string }> {
  if (!Device.isDevice) return { ok: false, message: 'Alerts work on a phone, not a simulator.' };
  const cur = await Notifications.getPermissionsAsync(), p = cur.granted ? cur : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { ok: false, message: `Alerts are off for ${BRAND.name} in your phone settings. Turn them on there, then try again.` };
  try {
    const r = await partnerApi.routePush(token, await fcmToken(), platform, Device.modelName ?? 'Phone');
    return r.ok ? { ok: true, message: 'Alerts are on for this phone.' } : { ok: false, message: r.error };
  } catch { return { ok: false, message: 'Alerts could not be turned on. Try again when you have signal.' }; }
}
