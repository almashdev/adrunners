// The phone's side of the site's one upload rule (src/features/uploads/send-file.ts): progress, three tries on a dropped
// connection or a server fault, a refusal (4xx) shown as it is. No React Native import, so it runs under node --test.
export interface Sent { status: number; json: unknown }
export interface UploadResult { ok: boolean; message: string; /** pressing Try again can help */ again: boolean; data?: unknown }
export interface UploadIo { post: () => Promise<Sent>; wait: (ms: number) => Promise<void>; report: (message: string) => void }

const PAUSE = [600, 1800];
export const DROPPED = 'No connection. We keep the file here: check your signal, then press Try again.';
export const SERVER = 'Our server could not take the file. We keep it here: press Try again.';

export async function sendWithRetry(io: UploadIo, what: string): Promise<UploadResult> {
  let r: Sent = { status: 0, json: null };
  const said = () => (r.json as { error?: string } | null)?.error;
  for (let n = 0; n < 3; n++) {
    if (n) await io.wait(PAUSE[n - 1]!);
    r = await io.post();
    if (r.status === 0 || r.status >= 500) continue;
    const ok = r.status < 300 && (r.json as { ok?: boolean } | null)?.ok === true;
    return { ok, message: ok ? '' : said() ?? (r.status === 413 ? 'The file is too large.' : 'The upload did not finish. Try again.'), again: false, data: r.json };
  }
  io.report(r.status === 0 ? `upload failed: Load failed; app ${what}, 3 tries` : `upload failed: app ${what}, server ${r.status}, 3 tries`);
  return { ok: false, message: r.status === 0 ? DROPPED : said() ?? SERVER, again: true };
}

/** React Native's XMLHttpRequest reports how much is sent; fetch does not. */
export function postForm(url: string, headers: Record<string, string>, body: FormData, onProgress: (pct: number) => void): Promise<Sent> {
  return new Promise((done) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.timeout = 180_000;
    x.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    x.onload = () => { let json: unknown = null; try { json = JSON.parse(x.responseText); } catch { /* a page, not an answer */ } done({ status: x.status, json }); };
    x.onerror = x.onabort = x.ontimeout = () => done({ status: 0, json: null });
    x.send(body);
  });
}

/** Sends a multipart body with the three tries, and one line to the site's error log when all fail. */
export const uploadForm = (site: string, url: string, headers: Record<string, string>, body: () => FormData, what: string, onProgress: (pct: number) => void = () => undefined) => sendWithRetry({
  post: () => postForm(url, headers, body(), onProgress),
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  report: (message) => void fetch(`${site}/api/client-error`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message, path: '/app' }) }).catch(() => undefined)
}, what);
