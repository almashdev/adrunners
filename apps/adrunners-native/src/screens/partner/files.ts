import { Linking } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { API_BASE, BUILD_HEADERS, partnerApi } from './session';
import { pdfName } from './logic';

/** Open one investor document: a PDF is saved to the phone's cache and handed to its own viewer or share sheet (never a WebView);
 *  a deck is an outside https address and opens in the phone's own browser. Returns the words to show on failure, or null. */
export async function openInvestorDocument(item: string): Promise<string | null> {
  const r = await partnerApi.openDocument(item);
  if (!r.ok) return r.error;
  if (!r.data.pdf) { await Linking.openURL(r.data.url).catch(() => undefined); return null; }
  try {
    const to = `${FileSystem.cacheDirectory}${pdfName(r.data.filename)}`;
    const d = await FileSystem.downloadAsync(r.data.url, to);
    if (d.status !== 200) return 'This link has expired. Open the document again from your portal.';
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open a PDF from here.';
    await Sharing.shareAsync(d.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Open the document' });
    return null;
  } catch { return 'No connection. Check your signal and try again.'; }
}

/** Open one print file: saved to the phone's cache and handed to the share sheet (never a WebView). The link is the key, as on the site. */
export async function openPrintFile(token: string, id: string, name: string): Promise<string | null> {
  try {
    const d = await FileSystem.downloadAsync(`${API_BASE.replace(/\/m\/v1$/, '')}/print-job/${token}/${id}`, `${FileSystem.cacheDirectory}${name.replace(/[^\w.-]+/g, '-')}`);
    if (d.status !== 200) return 'That file could not be opened. Try again.';
    if (!(await Sharing.isAvailableAsync())) return 'Sharing is not available on this phone.';
    await Sharing.shareAsync(d.uri);
    return null;
  } catch { return 'No connection. Check your signal and try again.'; }
}
/** The printer's answer, with a photo when there is one. Returns the words to show on a refusal, or null when it was saved. */
export async function sendPrint(token: string, what: string, fields: Record<string, string>, photo: { uri: string; name: string; type: string } | null): Promise<string | null> {
  const body = new FormData();
  for (const [k, v] of Object.entries({ ...fields, token, what })) body.append(k, v);
  if (photo) body.append('photo', { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
  try {
    const r = await fetch(`${API_BASE}/partner/print/act`, { method: 'POST', headers: BUILD_HEADERS, body });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    return j?.ok ? null : j?.error ?? 'That did not save. Try again.';
  } catch { return 'No connection. Check your signal and try again.'; }
}

const link = (token: string) => ({ ...BUILD_HEADERS, 'x-partner-link': token });
/** One document of a distributor to us. The link goes in a header, never in the address. The words of a refusal, or null when it was saved. */
export async function sendDocument(token: string, kind: string, ends: string, f: { uri: string; name: string; type: string }): Promise<string | null> {
  const body = new FormData();
  body.append('file', { uri: f.uri, name: f.name, type: f.type } as unknown as Blob);
  try {
    const r = await fetch(`${API_BASE}/partner/distributor/document?kind=${encodeURIComponent(kind)}&ends_on=${encodeURIComponent(ends)}`, { method: 'POST', headers: link(token), body });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    return j?.ok ? null : j?.error ?? 'That did not send. Try again.';
  } catch { return 'No connection. Check your signal and try again.'; }
}
/** Open one monthly statement of this distributor as PDF. */
export async function openMonthStatement(token: string, month: string): Promise<string | null> {
  try {
    const d = await FileSystem.downloadAsync(`${API_BASE}/partner/distributor/statement/${month}/file`, `${FileSystem.cacheDirectory}statement-${month.slice(0, 7)}.pdf`, { headers: link(token) });
    if (d.status !== 200) return 'That file could not be opened. Try again.';
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open the file from here.';
    await Sharing.shareAsync(d.uri, { mimeType: 'application/pdf', dialogTitle: 'Open the statement' });
    return null;
  } catch { return 'No connection. Check your signal and try again.'; }
}
/** Open a document this distributor sent, in the phone's own viewer. */
export async function openDocumentSent(token: string, id: string, pdf: boolean): Promise<string | null> {
  try {
    const d = await FileSystem.downloadAsync(`${API_BASE}/partner/distributor/document/${id}/file`, `${FileSystem.cacheDirectory}document.${pdf ? 'pdf' : 'jpg'}`, { headers: link(token) });
    if (d.status !== 200) return 'That file could not be opened. Try again.';
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open the file from here.';
    await Sharing.shareAsync(d.uri, { mimeType: pdf ? 'application/pdf' : 'image/jpeg', dialogTitle: 'Open the document' });
    return null;
  } catch { return 'No connection. Check your signal and try again.'; }
}
