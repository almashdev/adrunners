import { Linking } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { partnerApi } from './session';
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
