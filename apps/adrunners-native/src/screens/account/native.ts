// REQ-094 account area: the phone-only pieces behind one small door each (photo picker, file download, card sheet). They load
// on first use, so a build without the package still starts, and each says so in plain words instead of failing.
import { Platform } from 'react-native';
import { API_BASE, BUILD, getToken } from '../../session';
import { BRAND } from '../../brand';

const base = () => API_BASE;
const build = () => String(BUILD);
export const platformName: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';

/** The phone packages, loaded on first use. Each name is written out in full: the bundler follows a written name only, so a name in a
 *  variable would build and then never load on the phone. */
/* eslint-disable @typescript-eslint/no-require-imports */
const PACKAGES = {
  documents: () => require('expo-document-picker') as unknown,
  photos: () => require('expo-image-picker') as unknown,
  files: () => require('expo-file-system/legacy') as unknown,
  share: () => require('expo-sharing') as unknown,
  card: () => require('airwallex-payment-react-native') as unknown
};
/* eslint-enable @typescript-eslint/no-require-imports */
const load = <T,>(name: keyof typeof PACKAGES): T | null => { try { return PACKAGES[name]() as T; } catch { return null; } };

interface Picked { uri: string; name: string; type: string; size?: number }
interface PickerModule {
  requestMediaLibraryPermissionsAsync(): Promise<{ granted: boolean }>; requestCameraPermissionsAsync(): Promise<{ granted: boolean }>;
  launchImageLibraryAsync(o: object): Promise<{ canceled: boolean; assets?: Array<{ uri: string; fileName?: string | null; mimeType?: string | null; fileSize?: number }> }>;
  launchCameraAsync(o: object): Promise<{ canceled: boolean; assets?: Array<{ uri: string; fileName?: string | null; mimeType?: string | null; fileSize?: number }> }>;
}
interface DocModule { getDocumentAsync(o: object): Promise<{ canceled: boolean; assets?: Array<{ uri: string; name: string; mimeType?: string; size?: number }> }> }

/** Pick artwork: the photo library, the camera or a PDF from Files. Null when the person cancels. Throws plain words. */
export async function pickArtwork(from: 'library' | 'camera' | 'files'): Promise<Picked | null> {
  if (from === 'files') {
    const d = load<DocModule>('documents');
    if (!d) throw new Error('Choosing a file is not available in this build. Use the photo library instead.');
    const r = await d.getDocumentAsync({ type: ['application/pdf', 'image/png', 'image/jpeg'], copyToCacheDirectory: true });
    const a = r.assets?.[0];
    return r.canceled || !a ? null : { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/pdf', size: a.size };
  }
  const p = load<PickerModule>('photos');
  if (!p) throw new Error('The photo picker is not available in this build.');
  const perm = from === 'camera' ? await p.requestCameraPermissionsAsync() : await p.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(from === 'camera' ? 'Allow the camera in Settings to take a photo of your artwork.' : 'Allow photo access in Settings to pick your artwork.');
  const r = await (from === 'camera' ? p.launchCameraAsync : p.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 1, exif: false });
  const a = r.assets?.[0];
  if (r.canceled || !a) return null;
  const type = a.mimeType ?? (/\.png$/i.test(a.uri) ? 'image/png' : 'image/jpeg');
  return { uri: a.uri, name: a.fileName ?? `artwork.${type === 'image/png' ? 'png' : 'jpg'}`, type, size: a.fileSize };
}

/** Send one artwork file for a slot booking (multipart, with the member's token). The server runs the same checks as the site. */
export async function uploadArtwork(bookingId: string, f: Picked): Promise<{ ok: boolean; message: string }> {
  const body = new FormData();
  body.append('booking_id', bookingId);
  body.append('file', { uri: f.uri, name: f.name, type: f.type } as unknown as Blob);
  const token = await getToken();
  try {
    const r = await fetch(`${base()}/artwork`, { method: 'POST', headers: { accept: 'application/json', [BRAND.buildHeader]: build(), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    return j?.ok ? { ok: true, message: 'Uploaded. Thank you.' } : { ok: false, message: j?.error ?? 'The upload did not finish. Try again.' };
  } catch { return { ok: false, message: 'No connection. Check your signal and try again.' }; }
}

/** An image the server gives to anyone holding the link in its address. */
export const publicSource = (path: string) => ({ uri: `${base()}${path}`, headers: { [BRAND.buildHeader]: build() } });

interface FsModule { cacheDirectory: string | null; downloadAsync(url: string, to: string, o: { headers: Record<string, string> }): Promise<{ status: number; uri: string }> }
interface ShareModule { isAvailableAsync(): Promise<boolean>; shareAsync(uri: string, o?: object): Promise<void> }

/** Download a file the member may open (artwork, proof, signed document, receipt) and open the phone's share sheet. `path` is under /api/m/v1. */
export async function openFile(path: string, filename: string, signedIn = true): Promise<string | null> {
  const fs = load<FsModule>('files'), share = load<ShareModule>('share');
  if (!fs || !share || !fs.cacheDirectory) return 'Opening files is not available in this build.';
  const token = signedIn ? await getToken() : null;
  const safe = filename.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80) || 'file';
  const r = await fs.downloadAsync(`${base()}${path}`, `${fs.cacheDirectory}${safe}`, { headers: { [BRAND.buildHeader]: build(), ...(token ? { authorization: `Bearer ${token}` } : {}) } }).catch(() => null);
  if (!r || r.status !== 200) return 'That file could not be opened. Try again.';
  if (!(await share.isAvailableAsync())) return 'Sharing is not available on this phone.';
  await share.shareAsync(r.uri);
  return null;
}

interface AwxModule {
  initialize(env: 'production' | 'demo' | 'staging'): void;
  presentEntirePaymentFlow(session: object, config?: object): Promise<{ status: 'success' | 'inProgress' | 'cancelled' }>;
}
/** The card sheet of the payment provider (Airwallex's own native form: AdRunners never sees the card). */
export async function payWithCardSheet(card: { env: 'prod' | 'demo'; intent: string; secret: string; currency: string; customer: string | null; save: boolean }, totalCents: number, title: string): Promise<{ ok: boolean; message?: string; pending?: boolean }> {
  const m = load<AwxModule>('card');
  if (!m) return { ok: false, message: 'The card form is not available in this build. Update the app and try again: nothing was charged.' };
  try {
    m.initialize(card.env === 'prod' ? 'production' : 'demo');
    const session = { type: card.save && card.customer ? 'RecurringWithIntent' : 'OneOff', customerId: card.customer ?? undefined, paymentIntentId: card.intent, currency: card.currency, countryCode: 'CA', amount: totalCents / 100, isBillingRequired: false, paymentMethods: ['card'], clientSecret: card.secret };
    const r = await m.presentEntirePaymentFlow(session, { layout: 'tab', checkoutButton: { title } });
    if (r.status === 'cancelled') return { ok: false, message: 'The payment window was closed. Nothing was charged.' };
    return { ok: true, pending: r.status === 'inProgress' };
  } catch (e) { return { ok: false, message: e instanceof Error && e.message ? 'The card was not accepted. Try another card.' : 'The card form did not load. Check your connection and try again.' }; }
}
