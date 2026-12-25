// A sign-in that happens in the phone's own browser and comes back by an app link (PKCE, no WebView): the staff sign-in and the
// advertiser's Almash login (REQ-114). The rules are the kit's (@almash/kit/native-app/signin); this keeps the verifier in the
// Keychain between the two steps and tells the open screen how it ended.
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Linking } from 'react-native';
import { b64u, readReturn, startUrl, verifierFrom, verifierFresh } from '@almash/kit/native-app/signin';
import type { Answer } from '@almash/kit/native-app/api-core';
import { BRAND } from './brand';
import { authChanged } from './nav';
import { platform } from './session';

const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export type Ended = { ok: true } | { ok: false; message: string };
type Listener = (r: Ended) => void;

export function browserSignIn(o: {
  /** where the verifier waits */
  key: string; start: Parameters<typeof startUrl>[2]; back: Parameters<typeof readReturn>[2];
  /** the words for a refusal; `again` for a sign-in that took too long or was started elsewhere */
  words: (reason: string) => string; again: string;
  exchange: (code: string, verifier: string, platform: 'ios' | 'android', device: string) => Promise<Answer<{ token: string }>>;
  /** says why the site refused, when its own words are the ones to show */
  refused?: (a: { code: string; error: string }) => string;
  keep: (token: string) => Promise<void>;
}) {
  const listeners = new Set<Listener>();
  let unheard: Ended | null = null;   // a refusal that came back before the sign-in screen was open
  const tell = (r: Ended) => { if (listeners.size) listeners.forEach((f) => f(r)); else unheard = r.ok ? null : r; };

  /** Step 1: a fresh verifier in the Keychain, then the browser. `fresh`: the hub asks for the second step again (money). */
  async function start(o2: { fresh?: boolean } = {}): Promise<void> {
    const verifier = verifierFrom(Crypto.getRandomBytes(32));
    const challenge = b64u(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
    await SecureStore.setItemAsync(o.key, JSON.stringify({ verifier, at: Date.now() }), opts);
    await Linking.openURL(startUrl(BRAND.site, challenge, o.start) + (o2.fresh ? '&fresh=1' : ''));
  }
  /** Step 2: the browser came back to the app. The verifier is used once and dropped whatever happens. */
  async function finish(url: string): Promise<void> {
    const r = readReturn(url, BRAND.site, o.back);
    if (!r) return;
    const saved = await SecureStore.getItemAsync(o.key, opts);
    await SecureStore.deleteItemAsync(o.key, opts);
    if ('error' in r) return tell({ ok: false, message: o.words(r.error) });
    let v: { verifier?: string; at?: number } = {};
    try { v = JSON.parse(saved ?? '{}'); } catch { v = {}; }
    if (!v.verifier || typeof v.at !== 'number' || !verifierFresh(v.at)) return tell({ ok: false, message: o.again });
    const a = await o.exchange(r.code, v.verifier, platform, Device.modelName ?? 'Phone');
    if (!a.ok) return tell({ ok: false, message: a.code === 'offline' ? a.error : o.refused?.(a) ?? o.again });
    await o.keep(a.data.token);
    tell({ ok: true });
    authChanged();
  }
  // the return address can arrive while the app runs or as the address that started it
  Linking.addEventListener('url', ({ url }) => { finish(url).catch(() => {}); });
  Linking.getInitialURL().then((u) => (u ? finish(u) : undefined)).catch(() => {});

  return { start, tell,
    /** The sign-in screen hears how it ended, also when that was just before it opened. */
    on: (fn: Listener) => { listeners.add(fn); if (unheard) { fn(unheard); unheard = null; } return () => { listeners.delete(fn); }; } };
}
