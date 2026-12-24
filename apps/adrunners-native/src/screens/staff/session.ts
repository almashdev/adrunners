// The staff token: Keychain or Keystore only, under its own key, readable only while the phone is unlocked. It is never
// sent to the advertiser routes, and the advertiser token is never sent to the staff routes.
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Linking } from 'react-native';
import { createApi } from '../../api';
import { BRAND } from '../../brand';
import { endToken, platform } from '../../session';
import { authChanged } from '../../nav';
import { createStaffApi, type StaffMe } from './api';
import { b64u, readReturn, startUrl, verifierFrom, verifierFresh } from './sso';
import { SSO_DENIED } from './words';

const KEY = 'adrunners.staff.token';
const PKCE = 'adrunners.staff.pkce';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getStaffToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
async function setStaffToken(t: string | null): Promise<void> { cached = t; me = null; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const client = createApi(extra.apiBase ?? `${BRAND.site}/api/m/v1`, extra.build ?? 1, getStaffToken, undefined, BRAND.buildHeader);
/** The staff client (staff token), for the area APIs built on it (sales/salesSession.ts). */
export const staffClient = client;
export const staffApi = createStaffApi(client);

let me: StaffMe | null = null;
/** The signed-in staff member (cached for the session), or null. A refused token is dropped at once. */
export async function staffMe(fresh = false): Promise<StaffMe | null> {
  if (!(await getStaffToken())) return null;
  if (me && !fresh) return me;
  const r = await staffApi.me();
  if (r.ok) { me = r.data; return me; }
  if (r.code === 'auth') await setStaffToken(null);
  return null;
}

/** Step 1: a fresh verifier in the Keychain, then the phone's own browser at the site's staff sign-in. */
export async function startStaffSignIn(): Promise<void> {
  const verifier = verifierFrom(Crypto.getRandomBytes(32));
  const challenge = b64u(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
  await SecureStore.setItemAsync(PKCE, JSON.stringify({ verifier, at: Date.now() }), opts);
  await Linking.openURL(startUrl(BRAND.site, challenge));
}

type Listener = (r: { ok: true } | { ok: false; message: string }) => void;
const listeners = new Set<Listener>();
/** The sign-in screen hears how the browser sign-in ended. */
export const onStaffSignIn = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const tell = (r: Parameters<Listener>[0]) => listeners.forEach((f) => f(r));

/** Step 2: the browser came back to the app. The verifier is used once and dropped whatever happens. */
export async function finishStaffSignIn(url: string): Promise<boolean> {
  const r = readReturn(url, BRAND.site);
  if (!r) return false;
  const saved = await SecureStore.getItemAsync(PKCE, opts);
  await SecureStore.deleteItemAsync(PKCE, opts);
  if ('error' in r) { tell({ ok: false, message: (Object.hasOwn(SSO_DENIED, r.error) ? SSO_DENIED[r.error] : SSO_DENIED.token)! }); return true; }
  let v: { verifier?: string; at?: number } = {};
  try { v = JSON.parse(saved ?? '{}'); } catch { v = {}; }
  if (!v.verifier || typeof v.at !== 'number' || !verifierFresh(v.at)) { tell({ ok: false, message: SSO_DENIED.state! }); return true; }
  const a = await staffApi.signIn(r.code, v.verifier, platform, Device.modelName ?? 'Phone');
  if (!a.ok) { tell({ ok: false, message: a.code === 'offline' ? a.error : SSO_DENIED.state! }); return true; }
  await setStaffToken(a.data.token);
  tell({ ok: true });
  authChanged();
  return true;
}

export async function staffSignOut(): Promise<void> {
  await endToken('staff', await getStaffToken(), () => setStaffToken(null));
  authChanged();
}

// The return address can arrive while the app runs or as the address that started it.
Linking.addEventListener('url', ({ url }) => { finishStaffSignIn(url).catch(() => {}); });
Linking.getInitialURL().then((u) => (u ? finishStaffSignIn(u) : false)).catch(() => {});
