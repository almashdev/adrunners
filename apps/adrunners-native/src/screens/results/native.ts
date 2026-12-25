// The phone-only pieces of this area: one picture with its size, the print file written and shared, and the draft design kept on the phone.
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { BRAND } from '../../brand';
import { api } from '../../session';
import { resultsApi, type Changed, type Design, type Picture, type Pictures } from './model';

export const res = resultsApi(api);
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const base = extra.apiBase ?? `${BRAND.site}/api/m/v1`;

export interface Picked extends Picture { uri: string; name: string; type: string }
/** One photo from the library, as a JPEG or PNG the server takes. Null when the person cancels; throws plain words. */
export async function pickPicture(): Promise<Picked | null> {
  if (!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) throw new Error('Allow photo access in Settings to pick a picture.');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, exif: false, base64: true }), a = r.assets?.[0];
  if (r.canceled || !a?.base64) return null;
  if (a.base64.length * 0.75 > 5 * 1024 * 1024) throw new Error('That picture is over 5 MB. Pick a smaller one.');
  const type = a.base64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
  return { uri: a.uri, name: `picture.${type === 'image/png' ? 'png' : 'jpg'}`, type, w: a.width, h: a.height, data: `data:${type};base64,${a.base64}` };
}
/** Put a picture on the campaign page of a request, or take it off (no file). */
export async function sendPagePicture(token: string, which: 'logo' | 'photo', file: Picked | null): Promise<{ ok: true; data: Changed } | { ok: false; error: string }> {
  const body = new FormData();
  body.append('which', which);
  if (file) body.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  try {
    const r = await fetch(`${base}/results/${token}/picture`, { method: 'POST', headers: { accept: 'application/json', [BRAND.buildHeader]: String(extra.build ?? 1) }, body });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; data?: Changed } | null;
    return j?.ok && j.data ? { ok: true, data: j.data } : { ok: false, error: j?.error ?? 'The picture did not go through. Try again.' };
  } catch { return { ok: false, error: 'No connection. Check your signal and try again.' }; }
}
/** Write a PDF from the server to the phone and open the share sheet. */
export async function sharePdf(name: string, pdf: string): Promise<string | null> {
  if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) return 'Sharing is not available on this phone.';
  const uri = `${FileSystem.cacheDirectory}${name.replace(/[^A-Za-z0-9._-]/g, '-')}`;
  await FileSystem.writeAsStringAsync(uri, pdf, { encoding: 'base64' });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  return null;
}
const DRAFT = `${FileSystem.documentDirectory ?? ''}hanger-design.json`;
export const saveDraft = (d: { design: Design; pics: Pictures }) => FileSystem.writeAsStringAsync(DRAFT, JSON.stringify(d)).catch(() => undefined);
export async function readDraft(): Promise<{ design: Design; pics: Pictures } | null> {
  try { const d = JSON.parse(await FileSystem.readAsStringAsync(DRAFT)) as { design?: Design; pics?: Pictures }; return d.design?.v === 1 ? { design: d.design, pics: d.pics ?? {} } : null; } catch { return null; }
}
