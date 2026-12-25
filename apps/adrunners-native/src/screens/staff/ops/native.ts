// REQ-094 staff operations: the phone-only pieces (file picker, upload, download) with the staff token, and the ops API client.
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';
import { BRAND } from '../../../brand';
import { pickArtwork } from '../../account/native';
import { API_BASE as base, BUILD as build } from '../../../session';
import { getStaffToken, staffClient } from '../session';
import { uploadForm } from '../../../upload';
import { createOpsApi } from './api';
import { safeName } from './util';

export const opsApi = createOpsApi(staffClient);
export { pickArtwork };

/** Headers for a staff picture in an Image. */
export const staffSource = (path: string, h: Record<string, string>) => ({ uri: `${base}${path}`, headers: h });
export const headers = async (): Promise<Record<string, string>> => { const t = await getStaffToken(); return { accept: 'application/json', [BRAND.buildHeader]: String(build), ...(t ? { authorization: `Bearer ${t}` } : {}) }; };

/** Send one file (multipart) to a staff upload route with the staff token. The server runs the site's own checks. */
export async function uploadFile(path: string, fields: Record<string, string>, file: { uri: string; name: string; type: string } | null, done: string): Promise<{ ok: boolean; message: string }> {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  if (file) body.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  try {
    const r = await fetch(`${base}${path}`, { method: 'POST', headers: await headers(), body });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; data?: { message?: string } } | null;
    return j?.ok ? { ok: true, message: j.data?.message ?? done } : { ok: false, message: j?.error ?? 'The upload did not finish. Try again.' };
  } catch { return { ok: false, message: 'No connection. Check your signal and try again.' }; }
}

/** Artwork for a slot booking: the three tries of src/upload.ts, with progress. The same file twice is kept once. */
export async function uploadStaffArtwork(bookingId: string, file: { uri: string; name: string; type: string }, onProgress: (pct: number) => void): Promise<{ ok: boolean; message: string; again: boolean }> {
  const body = () => { const d = new FormData(); d.append('booking_id', bookingId); d.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob); return d; };
  const r = await uploadForm(BRAND.site, `${base}/staff/ops/artwork`, await headers(), body, 'staff artwork', onProgress);
  return { ok: r.ok, message: r.ok ? (r.data as { data?: { message?: string } }).data?.message ?? 'Uploaded.' : r.message, again: r.again };
}

/** Download a file the staff member may open (a PDF, a CSV, artwork) and hand it to the phone's share sheet. `path` is under /api/m/v1. */
export async function openStaffFile(path: string, filename: string): Promise<string | null> {
  if (!FileSystem.cacheDirectory) return 'Opening files is not available in this build.';
  const r = await FileSystem.downloadAsync(`${base}${path}`, `${FileSystem.cacheDirectory}${safeName(filename)}`, { headers: await headers() }).catch(() => null);
  if (!r || r.status !== 200) return 'That file could not be opened. Try again.';
  if (!(await Sharing.isAvailableAsync())) return 'Sharing is not available on this phone.';
  await Sharing.shareAsync(r.uri);
  return null;
}

/** An outside address in the phone's own browser (never a WebView). */
export const openOutside = (url: string) => Linking.openURL(url).catch(() => undefined);

/** Open one investor document version: a PDF is saved to the phone's cache and shared (never a WebView); a deck link opens in the phone's browser. */
export async function openInvestorVersion(id: string): Promise<string | null> {
  const r = await opsApi.investorVersion(id);
  if (!r.ok) return r.error;
  if (!r.data.pdf) { await openOutside(r.data.url); return null; }
  if (!FileSystem.cacheDirectory) return 'Opening files is not available in this build.';
  const d = await FileSystem.downloadAsync(r.data.url, `${FileSystem.cacheDirectory}${safeName(r.data.filename ?? 'document.pdf')}`).catch(() => null);
  if (!d || d.status !== 200) return 'This link has expired. Open the version again.';
  if (!(await Sharing.isAvailableAsync())) return 'Sharing is not available on this phone.';
  await Sharing.shareAsync(d.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  return null;
}
