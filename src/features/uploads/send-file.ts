// The one way a picked file goes to our own server (REQ-1312): progress, three tries
// on a dropped connection or a server fault, a plain reason, and one line in the client error log with no personal data.
// A refusal (4xx) is the server's answer: shown as it is and never sent again. No React here, so the tries are unit tested.

export interface UploadAnswer {
  ok: boolean;
  /** the server's words, or why it did not arrive */
  message: string;
  /** true when pressing Try again can help */
  again: boolean;
  /** true when more than one try was made: the first may have landed, so the page is read again */
  retried: boolean;
  data?: unknown;
}
export interface UploadIo {
  /** status 0: the connection dropped or timed out */
  post: (url: string, body: FormData, onProgress: (pct: number) => void) => Promise<{ status: number; json: unknown }>;
  online: () => boolean;
  wait: (ms: number) => Promise<void>;
  report: (message: string) => void;
}

const TRIES = 3;
const PAUSE = [600, 1800];
export const OFFLINE = 'You are offline. We keep the file here: connect, then press Try again.';
export const DROPPED = 'The connection dropped while the file was sending. We keep it here: press Try again.';
export const SERVER = 'Our server could not take the file. We keep it here: press Try again.';

/** `what` names the upload in the log ("artwork"): never a file name, an address or a token. */
export async function sendUploadWith(io: UploadIo, url: string, body: FormData, what: string, onProgress: (pct: number) => void = () => undefined): Promise<UploadAnswer> {
  let status = 0, said = '';
  for (let n = 0; n < TRIES; n++) {
    if (n) await io.wait(PAUSE[n - 1]!);
    if (!io.online()) return { ok: false, message: OFFLINE, again: true, retried: n > 0 };
    onProgress(0);
    const r = await io.post(url, body, onProgress);
    const j = (r.json && typeof r.json === 'object' ? r.json : {}) as { ok?: boolean; message?: string };
    status = r.status; said = typeof j.message === 'string' ? j.message : '';
    if (status === 0 || status >= 500) continue;
    const ok = status < 300 && j.ok === true;
    const words = said || (ok ? '' : status === 413 ? 'The file is too large.' : 'The upload did not finish. Try again.');
    return { ok, message: words, again: !ok && status < 400, retried: n > 0, data: r.json };
  }
  // "Load failed" files a dropped connection with the network errors, so it raises no To do (kit clientErrorKind)
  io.report(status === 0 ? `upload failed: Load failed; ${what}, ${TRIES} tries` : `upload failed: ${what}, server ${status}, ${TRIES} tries`);
  return { ok: false, message: status === 0 ? DROPPED : said || SERVER, again: true, retried: true };
}

/** fetch cannot report how much is sent, XMLHttpRequest can. */
function post(url: string, body: FormData, onProgress: (pct: number) => void): Promise<{ status: number; json: unknown }> {
  return new Promise((done) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    x.timeout = 180_000;
    x.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    x.onload = () => { let json: unknown = null; try { json = JSON.parse(x.responseText); } catch { /* a page, not an answer */ } done({ status: x.status, json }); };
    x.onerror = x.onabort = x.ontimeout = () => done({ status: 0, json: null });
    x.send(body);
  });
}

export const sendUpload = (url: string, body: FormData, what: string, onProgress?: (pct: number) => void): Promise<UploadAnswer> => sendUploadWith({
  post,
  online: () => navigator.onLine !== false,
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  report: (message) => void fetch('/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify({ message, path: '/' }) }).catch(() => undefined)
}, url, body, what, onProgress);
