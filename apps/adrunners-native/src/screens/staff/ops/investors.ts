// Pure view logic for /staff/investors (copies of the kit's investor/library.ts helpers, which the app cannot import: that module reads the server).
export interface LibraryVersion { id: string; version: number; file_kind: 'pdf' | 'link'; link_url: string | null; size_bytes: number | null; note: string | null; created_at: string; uploaded_by: string | null }
export interface LibraryItem { id: string; title: string; kind: string; version: number; file_kind: 'pdf' | 'link'; updated_at: string; updated_on: string; link_url: string | null; size_bytes?: number | null; archived?: boolean; history?: LibraryVersion[] }
export interface InvestorAdmin { library: { kinds: Array<{ key: string; label: string; items: LibraryItem[] }> }; investors: Array<{ id: string; name: string; email: string; status: 'active' | 'paused' | 'ended'; note: string | null; created_at: string; last_seen_at: string | null }> }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "November 24, 2026" from a Toronto date (YYYY-MM-DD) or an ISO time. */
export function longDate(s: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : '';
}
export function fileSize(n: number | null | undefined): string {
  if (!n) return '';
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}
/** "Version 2, updated November 24, 2026" */
export const docLine = (i: Pick<LibraryItem, 'version' | 'updated_on'>): string => `Version ${i.version}, updated ${longDate(i.updated_on)}`;
