import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { startSaved } from '@almash/kit/native-app/saved-files';
import { createApi } from './api';
import { KEEP, STRIP } from './kept';
import { BRAND } from './brand';
import { steadyFetch } from './net';
import { gate, watchAnswers } from './gate';
import { addEnding, flushEndings, type Ending, type EndingStore } from './signout';

// The token lives in the Keychain or Keystore only (never AsyncStorage), readable only while the phone is unlocked.
const KEY = 'adrunners.token';
const LOCK = 'adrunners.biometric';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
export async function setToken(t: string | null): Promise<void> { const was = await getToken(); if (was && was !== t) await saved.forget(was); cached = t; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
export const BUILD = extra.build ?? 1;
export const API_BASE = extra.apiBase ?? `${BRAND.site}/api/m/v1`;
/** What was opened before opens with no signal, for the person who opened it (src/kept.ts). */
const saved = startSaved({ base: API_BASE, keep: KEEP, strip: STRIP, version: Constants.expoConfig?.version ?? '0' });
/** The transport under every client in the app: a time limit, a second try for reads, and an eye on the answers. An 'auth' answer to a
 *  call that carried `held()` ends that session (`ended`); 'update_app' closes the app until it is updated. */
export const transport = (held: () => Promise<string | null>, ended: () => Promise<void> | void) => watchAnswers(saved.wrap(steadyFetch(fetch as never)), { held, ended, old: () => gate.set(true) });
let endedHere: () => void = () => {};
/** The shell hears when the advertiser's session ended by itself (90 days over, or signed out elsewhere). */
export const onSessionEnded = (f: () => void) => { endedHere = f; };
export const api = createApi(API_BASE, BUILD, getToken, transport(getToken, async () => { await setToken(null); endedHere(); }), BRAND.buildHeader);
export const platform: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';

// Signed out here at once; the server ends the token now, or on the next start when the phone had no signal.
const ENDINGS = 'adrunners.signouts';
const endings: EndingStore = { read: () => SecureStore.getItemAsync(ENDINGS, opts), write: (v) => (v ? SecureStore.setItemAsync(ENDINGS, v, opts) : SecureStore.deleteItemAsync(ENDINGS, opts)) };
export const sendSignOuts = () => flushEndings(endings, (e) => createApi(API_BASE, BUILD, async () => e.token, undefined, BRAND.buildHeader).post({ staff: '/staff/sign-out', investor: '/investor/sign-out', member: '/auth/sign-out' }[e.kind], {}));
export async function endToken(kind: Ending['kind'], token: string | null, forget: () => Promise<void>): Promise<void> {
  if (token) await addEnding(endings, { kind, token });
  await forget();
  sendSignOuts().catch(() => {});
}
export async function signOut(): Promise<void> { await endToken('member', await getToken(), () => setToken(null)); }

/** Face ID or fingerprint unlock, when the member turned it on in Settings. */
export const biometricOn = async () => (await SecureStore.getItemAsync(LOCK)) === '1';
export async function setBiometric(on: boolean): Promise<boolean> {
  if (on) {
    const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    if (!ok) return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on unlock for AdRunners' });
    if (!r.success) return false;
  }
  await SecureStore.setItemAsync(LOCK, on ? '1' : '0');
  return true;
}
export async function unlock(): Promise<boolean> {
  if (!(await biometricOn())) return true;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock AdRunners', fallbackLabel: 'Use passcode' });
  return r.success;
}

/** The portal that was open last, so the app starts there. */
const PORTAL = 'adrunners.portal';
export const lastPortal = { get: () => SecureStore.getItemAsync(PORTAL), set: (id: string) => SecureStore.setItemAsync(PORTAL, id) };
