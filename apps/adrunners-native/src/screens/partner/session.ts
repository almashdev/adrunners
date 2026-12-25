import * as SecureStore from 'expo-secure-store';
import { BRAND } from '../../brand';
import { createPartnerApi } from './api';
import { authChanged } from '../../nav';
import { API_BASE, BUILD, transport } from '../../session';

// The investor session and the referral partner and distributor links live in the Keychain or Keystore, each under its own key
// (never the advertiser's). They are separate people with separate links: one phone can hold all four; a printer keeps the last order opened.
export type PartnerKind = 'investor' | 'referral' | 'distributor' | 'printer';
const KEY: Record<PartnerKind, string> = { investor: 'adrunners.investor', referral: 'adrunners.referral', distributor: 'adrunners.distributor', printer: 'adrunners.printer' };
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const cache: Partial<Record<PartnerKind, string | null>> = {};

export async function getSecret(kind: PartnerKind): Promise<string | null> {
  if (cache[kind] === undefined) cache[kind] = await SecureStore.getItemAsync(KEY[kind], opts);
  return cache[kind] ?? null;
}
/** Keep (or with null, forget) one secret and tell the app shell to read the roles again. */
export async function setSecret(kind: PartnerKind, v: string | null): Promise<void> {
  cache[kind] = v;
  if (v) await SecureStore.setItemAsync(KEY[kind], v, opts); else await SecureStore.deleteItemAsync(KEY[kind], opts);
  authChanged();
}
export async function heldKinds(): Promise<PartnerKind[]> {
  const out: PartnerKind[] = [];
  for (const k of ['investor', 'referral', 'distributor', 'printer'] as const) if (await getSecret(k)) out.push(k);
  return out;
}

export { API_BASE };
/** For the printer's form with a photo and the print files (files.ts). */
export const BUILD_HEADERS: Record<string, string> = { accept: 'application/json', [BRAND.buildHeader]: String(BUILD) };
export const partnerApi = createPartnerApi(API_BASE, BUILD, BRAND.buildHeader, () => getSecret('investor'), transport(() => getSecret('investor'), () => setSecret('investor', null)));
