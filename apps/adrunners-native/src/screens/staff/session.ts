// The staff token: Keychain or Keystore only, under its own key, readable only while the phone is unlocked. It is never
// sent to the advertiser routes, and the advertiser token is never sent to the staff routes.
import * as SecureStore from 'expo-secure-store';
import { createApi } from '../../api';
import { BRAND } from '../../brand';
import { browserSignIn } from '../../browser-signin';
import { API_BASE, BUILD, endToken, transport } from '../../session';
import { authChanged } from '../../nav';
import { createStaffApi, type StaffMe } from './api';
import { SSO_DENIED } from './words';

const KEY = 'adrunners.staff.token';
const ROLE = 'adrunners.staff.role';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getStaffToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
async function setStaffToken(t: string | null): Promise<void> { cached = t; me = null; if (!t) await SecureStore.deleteItemAsync(ROLE, opts); if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

const client = createApi(API_BASE, BUILD, getStaffToken, transport(getStaffToken, async () => { await setStaffToken(null); tell({ ok: false, message: 'Your staff session ended. It lasts 12 hours. Sign in again.' }); authChanged(); }), BRAND.buildHeader);
/** The staff client (staff token), for the area APIs built on it (sales/salesSession.ts). */
export const staffClient = client;
export const staffApi = createStaffApi(client);

let me: StaffMe | null = null;
/** The signed-in staff member (cached for the session), null when signed out, 'away' when the phone holds a session but the site
 *  cannot be reached now. A refused token is dropped at once. */
export async function staffMe(fresh = false): Promise<StaffMe | null | 'away'> {
  if (!(await getStaffToken())) return null;
  if (me && !fresh) return me;
  const r = await staffApi.me();
  if (r.ok) { me = r.data; await SecureStore.setItemAsync(ROLE, me.role, opts); return me; }
  if (r.code === 'auth') { await setStaffToken(null); return null; }
  return me ?? 'away';
}
/** The role this phone is signed in with: the site's answer, or offline the one it gave last. */
export async function staffRole(): Promise<string | null> {
  const m = await staffMe(true);
  return m === 'away' ? SecureStore.getItemAsync(ROLE, opts) : m?.role ?? null;
}

const flow = browserSignIn({ key: 'adrunners.staff.pkce', start: '/sso/start', back: '/app/staff-callback', again: SSO_DENIED.state!,
  words: (reason) => (Object.hasOwn(SSO_DENIED, reason) ? SSO_DENIED[reason] : SSO_DENIED.token)!, exchange: staffApi.signIn, keep: async (token) => {
    const old = await getStaffToken();
    await setStaffToken(token);
    // a second step made for money replaces this phone's session: the one before it ends
    if (old && old !== token) await endToken('staff', old, async () => {});
  } });
export const startStaffSignIn = () => flow.start();
/** Money needs a second step from the last 15 minutes: the hub asks for it again and the person comes back to the same screen. */
export const stepUpStaff = () => flow.start({ fresh: true });
/** The sign-in screen hears how the browser sign-in ended, or that a session ended. */
export const onStaffSignIn = flow.on;
const tell = flow.tell;

export async function staffSignOut(): Promise<void> {
  await endToken('staff', await getStaffToken(), () => setStaffToken(null));
  authChanged();
}
