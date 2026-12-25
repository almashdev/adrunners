import 'server-only';
import { checkUpload } from '@almash/kit/security';
import { BLEED, layout, printChecks, SIZES, toSvg, type Check, type Design, type Faces, type PictureId, type Pictures, type Shape, type Side } from '@/features/design/engine';
import glyphs from '@/features/design/glyphs.json';
import { readDesign } from '@/features/design/model';
import { imageSize } from '@/lib/image-size';
import { saveArtwork } from './artwork';
import { cleanPicture } from './picture';
import { readResults, resultsDo } from './results';

// The hanger designer on the server: the print file is drawn from the same shapes as the preview on the screen
// (src/features/design/engine.ts), so what a person saw is what is printed.

const faces = glyphs as unknown as Faces;
const PIC_MAX = 5 * 1024 * 1024;
export const DESIGN_BODY_MAX = 15 * 1024 * 1024;
type Files = Partial<Record<PictureId, { bytes: Uint8Array; ext: 'png' | 'jpg'; w: number; h: number }>>;
export interface Job { design: Design; files: Files; pics: Pictures; sides: Side[]; checks: Check[] }

/** A design and its pictures from a request body. `qr` is the counted code of a request; '' (no web address of our own yet) leaves
 *  the code to the web address on the piece. The kind of a picture is read from its bytes, never from its name. */
export function readJob(body: Record<string, unknown> | null, qr?: string): { ok: true; job: Job } | { ok: false; message: string } {
  const d = readDesign(body?.design);
  if (!d) return { ok: false, message: 'That design could not be read. Reload the page and try again.' };
  const design = qr === undefined ? d : { ...d, qr }, files: Files = {}, raw = (body?.pictures ?? {}) as Record<string, unknown>;
  for (const id of ['logo', 'photo'] as const) {
    if (typeof raw[id] !== 'string' || !raw[id]) continue;
    const bytes = new Uint8Array(Buffer.from((raw[id] as string).replace(/^data:[^,]*,/, ''), 'base64'));
    const check = checkUpload(bytes, { kind: 'image', maxBytes: PIC_MAX }), size = check.ok ? imageSize(bytes) : null;
    if (!check.ok || !size || check.ext === 'pdf' || size.width * size.height > 60_000_000) return { ok: false, message: `Your ${id} could not be read. Pick a PNG or JPEG picture under 5 MB.` };
    files[id] = { bytes, ext: check.ext, w: size.width, h: size.height };
  }
  const pics: Pictures = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, { w: f.w, h: f.h }]));
  const sides = layout(design, faces, pics);
  return { ok: true, job: { design, files, pics, sides, checks: printChecks(design, sides) } };
}

const M = 30, MARK = 14;
const rounded = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}L${x + w - r} ${y}Q${x + w} ${y} ${x + w} ${y + r}L${x + w} ${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}L${x + r} ${y + h}Q${x} ${y + h} ${x} ${y + h - r}L${x} ${y + r}Q${x} ${y} ${x + r} ${y}Z`;
// One print file is made at a time, and a few may wait: a burst of large pictures never holds up the rest of the site.
let line: Promise<unknown> = Promise.resolve(), waiting = 0;
export class Busy extends Error {}
export const BUSY = 'Many files are being made right now. Try again in a minute.';
export function designPdf(job: Job): Promise<Uint8Array> {
  if (waiting >= 6) return Promise.reject(new Busy('busy'));
  waiting++;
  const mine = line.then(() => drawPdf(job)).finally(() => { waiting--; });
  line = mine.catch(() => undefined);
  return mine;
}
/** The print file: one page a side, 0.125 in of bleed, trim marks outside it, and the page boxes a print shop reads. */
async function drawPdf(job: Job): Promise<Uint8Array> {
  const L = await import('pdf-lib');
  const doc = await L.PDFDocument.create(), note = await doc.embedFont(L.StandardFonts.Helvetica);
  const { design: d, files } = job, size = SIZES.find((s) => s.id === d.size)!, latin = (t: string) => t.replace(/[^\x20-\x7e]/g, '');
  doc.setTitle(`${latin(d.business) || 'Door hanger'}: ${size.label}`); doc.setAuthor('AdRunners'); doc.setCreator('AdRunners hanger designer');
  const col = (hex: string) => L.rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  const images: Partial<Record<PictureId, Awaited<ReturnType<typeof doc.embedPng>>>> = {};
  for (const id of ['logo', 'photo'] as const) { const f = files[id]; if (!f) continue;
    // 300 dots an inch over the longest side of a hanger is enough for print; a see-through logo is opened in full by pdf-lib, so it is smaller
    const p = await cleanPicture(f.bytes, id === 'logo' ? 1400 : 3400);
    if (!p) throw new Error('picture');
    images[id] = p.ext === 'png' ? await doc.embedPng(p.bytes) : await doc.embedJpg(p.bytes);
  }
  job.sides.forEach((side, i) => {
    const W = side.w + 2 * M, H = side.h + 2 * M, page = doc.addPage([W, H]);
    page.setBleedBox(M - BLEED, M - BLEED, side.w + 2 * BLEED, side.h + 2 * BLEED); page.setTrimBox(M, M, side.w, side.h); page.setArtBox(M, M, side.w, side.h);
    const X = (x: number) => M + x, Y = (y: number) => H - M - y;
    // nothing is drawn past the bleed
    page.pushOperators(L.pushGraphicsState(), L.rectangle(M - BLEED, M - BLEED, side.w + 2 * BLEED, side.h + 2 * BLEED), L.clip(), L.endPath(), L.setLineJoin(L.LineJoinStyle.Round));
    const draw = (s: Shape) => {
      if (s.t === 'rect') {
        if (s.r) page.drawSvgPath(rounded(0, 0, s.w, s.h, Math.min(s.r, s.w / 2, s.h / 2)), { x: X(s.x), y: Y(s.y), color: col(s.fill), opacity: s.o ?? 1 });
        else page.drawRectangle({ x: X(s.x), y: Y(s.y + s.h), width: s.w, height: s.h, color: col(s.fill), opacity: s.o ?? 1 });
      } else if (s.t === 'path') {
        if (s.d) page.drawSvgPath(s.d, { x: X(s.x), y: Y(s.y), scale: s.s, ...(s.stroke ? { borderColor: col(s.stroke), borderWidth: s.sw ?? 1, borderLineCap: L.LineCapStyle.Round, borderOpacity: s.o ?? 1 } : { color: col(s.fill ?? '#000000'), opacity: s.o ?? 1 }) });
      } else {
        const im = images[s.id]; if (!im) return;
        const k = s.fit === 'cover' ? Math.max(s.w / im.width, s.h / im.height) : Math.min(s.w / im.width, s.h / im.height), w = im.width * k, h = im.height * k;
        page.pushOperators(L.pushGraphicsState(), L.rectangle(X(s.x), Y(s.y + s.h), s.w, s.h), L.clip(), L.endPath());
        page.drawImage(im, { x: X(s.x) + (s.w - w) / 2, y: Y(s.y + s.h) + (s.h - h) / 2, width: w, height: h });
        page.pushOperators(L.popGraphicsState());
      }
    };
    side.shapes.forEach(draw);
    page.pushOperators(L.popGraphicsState());
    const line = (x1: number, y1: number, x2: number, y2: number) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.35, color: L.rgb(0, 0, 0) });
    const gap = BLEED + 3;
    for (const x of [M, M + side.w]) { line(x, M - gap, x, M - gap - MARK); line(x, M + side.h + gap, x, M + side.h + gap + MARK); }
    for (const y of [M, M + side.h]) { line(M - gap, y, M - gap - MARK, y); line(M + side.w + gap, y, M + side.w + gap + MARK, y); }
    page.drawText(`${size.label}, ${d.slot === 'flyer' ? 'flyer' : 'door hanger'}, ${i ? 'back' : 'front'}, 0.125 in bleed${d.slot === 'flyer' ? '' : ', hole cut by the printer at the top centre'}`, { x: M + 6, y: 8, size: 5.5, font: note, color: L.rgb(0.35, 0.35, 0.35) });
  });
  return doc.save();
}

/** For the phone app: the drawings and the checks. A picture is named, not sent back; the app puts its own copy in. */
export function designPreview(raw: unknown, sizes: unknown, qr?: string): { sides: string[]; checks: Check[] } | null {
  const d = readDesign(raw); if (!d) return null;
  const design = qr === undefined ? d : { ...d, qr }, pics: Pictures = {}, s = (sizes ?? {}) as Record<string, { w?: unknown; h?: unknown } | undefined>;
  for (const id of ['logo', 'photo'] as const) { const w = Number(s[id]?.w), h = Number(s[id]?.h); if (w > 0 && h > 0 && w < 20_000 && h < 20_000) pics[id] = { w, h }; }
  const sides = layout(design, faces, pics);
  return { sides: sides.map((x, i) => toSvg(x, { logo: 'pic:logo', photo: 'pic:photo' }, { title: i ? 'Back' : 'Front', id: `p${i}`, hole: design.slot === 'door_hanger' })), checks: printChecks(design, sides) };
}

export const pdfName = (d: Design): string => `${d.business.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'door-hanger'}-${d.size.replace('.', '-')}.pdf`;

export interface Attached { ok: boolean; status?: number; message: string; number?: string }
/** Puts the design on a request as its artwork file. The QR code becomes the request's own counted code, and leads to the
 *  web address on the piece when the advertiser has not set one yet. */
export async function attachDesign(req: Request, token: string, body: Record<string, unknown> | null, maxMb: number): Promise<Attached> {
  const r = await readResults({ token }).catch(() => null);
  if (!r) return { ok: false, status: 404, message: 'That request was not found. Open the link in the email about your request.' };
  const read = readJob(body, r.scan_url ?? '');
  if (!read.ok) return { ok: false, status: 400, message: read.message };
  const stop = read.job.checks.find((c) => c.level === 'stop');
  if (stop) return { ok: false, status: 422, message: stop.text };
  const pdf = await designPdf(read.job).catch((e) => { if (e instanceof Busy) return null; throw e; }), name = pdfName(read.job.design);
  if (!pdf) return { ok: false, status: 503, message: BUSY };
  const out = await saveArtwork({ token }, '', new File([pdf as BlobPart], name, { type: 'application/pdf' }), maxMb, name);
  if (!out.ok) return { ok: false, status: out.status, message: out.message };
  let where = '';
  if (!r.scan_url) where = read.job.design.web.trim() ? ` The QR code opens ${read.job.design.web.trim()}.` : '';
  else if (r.url || (r.target === 'page' && r.page?.status === 'live')) where = '';
  else if (read.job.design.web.trim()) {
    const set = await resultsDo(req, { token }, 'tracking', { url: read.job.design.web, target: 'url' });
    where = set.ok ? ` The QR code opens ${read.job.design.web.trim()} and counts each scan.` : ' Tell us on your request page where the QR code should lead.';
  } else where = ' Tell us on your request page where the QR code should lead.';
  return { ok: true, number: out.number, message: `Your design is on request ${out.number}. We check it and send you a proof.${where}` };
}
