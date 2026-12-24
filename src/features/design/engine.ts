// The hanger designer's one layout engine. Pure code: a design (words, colours, pictures) goes in, a list of shapes comes
// out, in points (1/72 inch) from the top left of the cut line. The live preview (toSvg), the picture in the phone app
// and the print PDF (src/server/design-pdf.ts) all draw this same list, so what is on the screen is what is printed.
// Letters are drawn as outlines (glyphs.json, made by scripts/hanger-glyphs.py from open-licence faces).
// Icons are from lucide (ISC licence).
import qrcode from 'qrcode-generator';
import icons from './icons.json' with { type: 'json' };

export type FaceId = 'text' | 'strong' | 'modern' | 'poster' | 'classic';
export interface Face { cap: number; glyphs: Record<string, [number, string]>; kern: Record<string, number> }
export type Faces = Record<FaceId, Face>;

export const SIZES = [
  { id: '4x7', label: '4 x 7 in', w: 288, h: 504 }, { id: '4x9', label: '4 x 9 in', w: 288, h: 648 },
  { id: '4x11', label: '4 x 11 in', w: 288, h: 792 }, { id: '5.5x8.5', label: '5.5 x 8.5 in', w: 396, h: 612 }
] as const;
export const SLOTS = [{ id: 'door_hanger', label: 'Door hanger' }, { id: 'flyer', label: 'Flyer' }] as const;
export const STYLES = [{ id: 'band', label: 'Band' }, { id: 'diagonal', label: 'Slant' }, { id: 'poster', label: 'Poster' }, { id: 'frame', label: 'Frame' }] as const;
export const HEAD_FACES = [{ id: 'modern', label: 'Modern' }, { id: 'poster', label: 'Tall' }, { id: 'classic', label: 'Classic' }] as const;
export type StyleId = (typeof STYLES)[number]['id'];
export type PictureId = 'logo' | 'photo';

export interface Design {
  v: 1; slot: 'door_hanger' | 'flyer'; size: (typeof SIZES)[number]['id']; style: StyleId; industry: string; face: 'modern' | 'poster' | 'classic';
  main: string; accent: string;
  business: string; headline: string; offer: string; points: string[]; code: string; fine: string;
  phone: string; web: string; address: string;
  /** where the QR code leads; empty follows the web address */ qr: string; qrLabel: string;
  back: boolean; backTitle: string; backText: string;
}
export interface Picture { /** pixels */ w: number; h: number }
export type Pictures = Partial<Record<PictureId, Picture>>;

/** The longest each field may be: the forms, the server and the phone app read the same list. */
export const LIMITS = { business: 60, headline: 80, offer: 90, point: 60, points: 5, code: 20, fine: 160, phone: 32, web: 80, address: 90, qr: 300, qrLabel: 40, backTitle: 60, backText: 260 } as const;

const IN = 72;
export const BLEED = 0.125 * IN;
export const SAFE = 0.1875 * IN;
/** The round part of a door hanger that nothing may be placed on. The exact cut is confirmed on the proof. */
export const HOLE = { y: 1 * IN, r: 0.7 * IN };

export type Shape =
  | { t: 'rect'; x: number; y: number; w: number; h: number; fill: string; r?: number; o?: number }
  | { t: 'path'; d: string; x: number; y: number; s: number; fill?: string; stroke?: string; sw?: number; o?: number }
  | { t: 'img'; id: PictureId; x: number; y: number; w: number; h: number; fit: 'cover' | 'contain' };
export interface TextBox { what: string; size: number; x: number; y: number; w: number; h: number; fg: string; bg: string; fits: boolean }
export interface Side { w: number; h: number; shapes: Shape[]; texts: TextBox[]; qr: { size: number; text: string } | null; pictures: Array<{ id: PictureId; dpi: number }> }

// ---- colour
const INK = '#14181C', WHITE = '#FFFFFF', PAPER = '#FFFFFF';
export const isColour = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
export const contrast = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };
/** Black or white, whichever reads better on this colour. */
export const onColour = (bg: string): string => (contrast(WHITE, bg) >= contrast(INK, bg) ? WHITE : INK);
/** The brand colour as a text colour on paper, or ink when it is too pale to read. */
export const readable = (c: string, bg = PAPER): string => (contrast(c, bg) >= 4.5 ? c : onColour(bg));

// ---- text
const known = (s: string, f: Face): string => [...s.normalize('NFC').replace(/[\u2010-\u2015]/g, '-')].map((c) => (f.glyphs[c] ? c : f.glyphs[c.normalize('NFD')[0]!] ? c.normalize('NFD')[0]! : '')).join('');
export const measure = (s: string, f: Face): number => { let w = 0; for (let i = 0; i < s.length; i++) w += (f.glyphs[s[i]!]?.[0] ?? 0) + (f.kern[s.slice(i, i + 2)] ?? 0); return w / 1000; };
/** One line as a single outline, in units of 1/1000 of the text size, the baseline at 0. */
export function outline(s: string, f: Face): string {
  let x = 0, d = '';
  for (let i = 0; i < s.length; i++) {
    const g = f.glyphs[s[i]!]; if (!g) continue;
    const at = Math.round(x);
    d += at ? g[1].replace(/([MLHVQTCZ])([^MLHVQTCZ]*)/g, (_, c: string, a: string) => {
      if (c === 'V' || c === 'Z') return c + a;
      const n = a.match(/-?\d+/g)!.map(Number);
      return c + (c === 'H' ? n.map((v) => v + at) : n.map((v, k) => (k % 2 ? v : v + at))).join(' ');
    }) : g[1];
    x += g[0] + (f.kern[s.slice(i, i + 2)] ?? 0);
  }
  return d;
}
function wrap(text: string, f: Face, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.trim().split(/\s+/)) { const next = line ? `${line} ${w}` : w; if (line && measure(next, f) > max) { out.push(line); line = w; } else line = next; }
    out.push(line);
  }
  return out.filter((l, i) => l || (i && i < out.length - 1));
}
/** The largest size at which the text fits the box, between min and max. */
export function fitText(raw: string, f: Face, w: number, h: number, max: number, min: number, lh: number): { size: number; lines: string[]; fits: boolean } {
  const text = known(raw.replace(/[^\S\n]+/g, ' ').trim(), f).replace(/\n{3,}/g, '\n\n');
  for (let size = max; ; size -= size > 24 ? 1 : 0.5) {
    const s = Math.max(size, min), lines = wrap(text, f, w / s);
    const fits = lines.length * s * lh <= h + 0.01 && lines.every((l) => measure(l, f) * s <= w + 0.01);
    if (fits || s <= min) return { size: s, lines, fits };
  }
}

// ---- a side being drawn
class Sheet {
  shapes: Shape[] = []; texts: TextBox[] = []; qr: Side['qr'] = null; pictures: Side['pictures'] = [];
  readonly w: number; readonly h: number; readonly faces: Faces; readonly pics: Pictures;
  constructor(w: number, h: number, faces: Faces, pics: Pictures) { this.w = w; this.h = h; this.faces = faces; this.pics = pics; }
  rect(x: number, y: number, w: number, h: number, fill: string, r = 0, o = 1) { if (w > 0 && h > 0) this.shapes.push({ t: 'rect', x, y, w, h, fill, ...(r ? { r } : {}), ...(o < 1 ? { o } : {}) }); }
  /** a full-width block that runs into the bleed on both sides (and at the top or bottom edge) */
  band(y: number, h: number, fill: string, o = 1) {
    const top = y <= 0 ? -BLEED : y, end = y + h >= this.h ? this.h + BLEED : y + h;
    this.rect(-BLEED, top, this.w + 2 * BLEED, end - top, fill, 0, o);
  }
  poly(points: Array<[number, number]>, fill: string) { this.shapes.push({ t: 'path', d: `M${points.map(([x, y]) => `${x} ${y}`).join('L')}Z`, x: 0, y: 0, s: 1, fill }); }
  icon(id: string, x: number, y: number, size: number, colour: string, weight = 2, o = 1) {
    const paths = (icons as Record<string, string[]>)[id] ?? (icons as Record<string, string[]>).other!;
    for (const d of paths) this.shapes.push({ t: 'path', d, x, y, s: size / 24, stroke: colour, sw: weight, ...(o < 1 ? { o } : {}) });
  }
  /** Text fitted in a box; returns the height it took. */
  text(what: string, raw: string, o: { face: FaceId; x: number; y: number; w: number; h: number; max: number; min: number; fg: string; bg: string; align?: 'left' | 'center'; lh?: number; v?: 'top' | 'middle' }): number {
    if (!raw.trim() || o.w <= 0) return 0;
    const f = this.faces[o.face], lh = o.lh ?? 1.25, r = fitText(raw, f, o.w, o.h, o.max, o.min, lh), used = r.lines.length * r.size * lh;
    const top = o.v === 'middle' ? o.y + Math.max(0, (o.h - used) / 2) : o.y;
    let widest = 0;
    r.lines.forEach((l, i) => {
      if (!l) return;
      const width = measure(l, f) * r.size; widest = Math.max(widest, width);
      const x = o.align === 'center' ? o.x + (o.w - width) / 2 : o.x;
      this.shapes.push({ t: 'path', d: outline(l, f), x, y: top + i * r.size * lh + r.size * lh / 2 + f.cap / 2000 * r.size, s: r.size / 1000, fill: o.fg });
    });
    this.texts.push({ what, size: r.size, x: o.align === 'center' ? o.x + (o.w - widest) / 2 : o.x, y: top, w: widest, h: used, fg: o.fg, bg: o.bg, fits: r.fits });
    return used;
  }
  picture(id: PictureId, x: number, y: number, w: number, h: number, fit: 'cover' | 'contain'): boolean {
    const p = this.pics[id]; if (!p || w <= 0 || h <= 0) return false;
    this.shapes.push({ t: 'img', id, x, y, w, h, fit });
    const scale = fit === 'cover' ? Math.max(w / p.w, h / p.h) : Math.min(w / p.w, h / p.h);
    this.pictures.push({ id, dpi: Math.round(IN / scale) });
    return true;
  }
  code(text: string, x: number, y: number, size: number) {
    this.rect(x, y, size, size, WHITE, 4);
    const m = qrRows(text), n = m.length, cell = size / (n + 5);
    let d = '';
    m.forEach((row, r) => { for (let c = 0; c < n; c++) if (row[c]) { let e = c; while (e < n && row[e]) e++; d += `M${c} ${r}H${e}V${r + 1}H${c}Z`; c = e; } });
    this.shapes.push({ t: 'path', d, x: x + 2.5 * cell, y: y + 2.5 * cell, s: cell, fill: '#000000' });
    this.qr = { size, text };
  }
}
/** The QR code of a text as rows of dark and light squares. */
export function qrRows(text: string): boolean[][] {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_x, c) => qr.isDark(r, c)));
}
export const qrTarget = (d: Pick<Design, 'qr' | 'web'>): string => { const u = (d.qr || d.web).trim(); return !u ? '' : /^https?:\/\//i.test(u) ? u : `https://${u}`; };
const shown = (web: string) => web.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

// ---- the parts every style shares
function brand(s: Sheet, d: Design, x: number, y: number, w: number, h: number, fg: string, bg: string, align: 'left' | 'center') {
  if (s.pics.logo) {
    // a logo sits on white, so any logo reads on any colour
    const p = s.pics.logo, lw = Math.min(w, (h - 8) * (p.w / p.h) + 14), lx = align === 'center' ? x + (w - lw) / 2 : x;
    if (bg !== WHITE) s.rect(lx, y, lw, h, WHITE, 5);
    s.picture('logo', lx + (bg !== WHITE ? 7 : 0), y + 4, lw - (bg !== WHITE ? 14 : 0), h - 8, 'contain');
  } else s.text('business name', d.business, { face: 'strong', x, y, w, h, max: Math.min(17, h * 0.6), min: 8, fg, bg, align, v: 'middle', lh: 1.15 });
}
function points(s: Sheet, list: string[], x: number, y: number, w: number, h: number, fg: string, bg: string, tick: string): number {
  if (!list.length) return 0;
  if (h < 12) { s.texts.push({ what: 'list', size: 8, x, y, w: 0, h: 0, fg, bg, fits: false }); return 0; }
  // one size for the whole list: the largest at which all of it fits
  let size = 13;
  const f = s.faces.text, lh = 1.3, gap = 5, lines = (z: number) => list.map((p) => fitText(p, f, w - z - 9, 1e4, z, z, lh).lines.length);
  while (size > 8 && lines(size).reduce((a, n) => a + n * size * lh + gap, -gap) > h) size -= 0.5;
  let at = y;
  list.forEach((p, i) => {
    s.icon('_check', x, at + (size * lh - size) / 2, size, tick, 3);
    const n = lines(size)[i]! * size * lh;
    if (at + n > y + h + 0.5) s.texts.push({ what: 'list', size, x, y: at, w: 0, h: 0, fg, bg, fits: false });
    s.text('list', p, { face: 'text', x: x + size + 7, y: at, w: w - size - 9, h: n + 0.1, max: size, min: size, fg, bg, lh });
    at += n + gap;
  });
  return at - gap - y;
}
const contacts = (d: Design): Array<[string, string]> => [['_phone', d.phone.trim()], ['_web', shown(d.web)], ['_pin', d.address.trim()]].filter((c): c is [string, string] => !!c[1]);
/** The foot of a side: how to reach the business on the left, the QR code on the right. */
function foot(s: Sheet, d: Design, y: number, h: number, fg: string, bg: string, inset = 0) {
  const x = SAFE + 2 + inset, w = s.w - 2 * x, target = qrTarget(d);
  const q = target ? Math.min(h - (d.qrLabel ? 12 : 0), w * 0.36, 1.3 * IN) : 0;
  if (q) {
    const qy = y + (h - q - (d.qrLabel ? 12 : 0)) / 2, qx = s.w - x - q;
    s.code(target, qx, qy, q);
    if (d.qrLabel) s.text('QR label', d.qrLabel, { face: 'strong', x: qx - 6, y: qy + q + 2, w: q + 12, h: 10, max: 8, min: 6, fg, bg, align: 'center', lh: 1.1 });
  }
  const list = contacts(d), room = w - (q ? q + 12 : 0), each = Math.min(24, h / Math.max(1, list.length));
  let at = y + (h - each * list.length) / 2;
  list.forEach(([ic, t], i) => {
    const big = i === 0 && ic === '_phone';
    s.icon(ic, x, at + each / 2 - 6, 12, fg, 2);
    s.text(ic === '_phone' ? 'phone' : ic === '_web' ? 'web address' : 'address', t, { face: big ? 'strong' : 'text', x: x + 17, y: at, w: room - 17, h: each, max: big ? 16 : 10.5, min: 6.5, fg, bg, v: 'middle', lh: 1.1 });
    at += each;
  });
}
function offerCard(s: Sheet, d: Design, x: number, y: number, w: number, h: number, fill: string) {
  const fg = onColour(fill);
  s.rect(x, y, w, h, fill, 9);
  const codeH = d.code.trim() ? 15 : 0;
  s.text('offer', d.offer, { face: d.face, x: x + 10, y: y + 6, w: w - 20, h: h - 12 - codeH, max: 34, min: 9, fg, bg: fill, align: 'center', v: 'middle', lh: 1.1 });
  if (codeH) s.text('offer code', `Use code ${d.code.trim()}`, { face: 'strong', x: x + 10, y: y + h - codeH - 5, w: w - 20, h: codeH, max: 10.5, min: 7, fg, bg: fill, align: 'center', v: 'middle', lh: 1.1 });
}
const listOf = (d: Design) => d.points.map((p) => p.trim()).filter(Boolean).slice(0, LIMITS.points);

function front(s: Sheet, d: Design) {
  const { w: W, h: H } = s, x = SAFE + 2, w = W - 2 * x, on = onColour(d.main), hang = d.slot === 'door_hanger';
  const top = hang ? HOLE.y + HOLE.r + 8 : SAFE + 4, footH = Math.min(1.45 * IN, H * 0.17), footY = H - SAFE - footH, list = listOf(d).slice(0, d.back ? 3 : 5);
  const fine = d.fine.trim() ? 13 : 0, photo = !!s.pics.photo, tight = hang && H < 560 ? 0.62 : 1;
  const end = footY - fine - 8;
  if (d.style === 'poster') {
    s.band(0, H, d.main);
    s.icon(d.industry, W * 0.36, H * 0.3, W * 0.95, on, 1.1, 0.1);
    brand(s, d, x, top, w, 30, on, d.main, 'left');
    const offerH = d.offer.trim() ? Math.max(54, H * 0.12) : 0, pic = photo ? tight * Math.min(H * 0.2, (end - top) * 0.32) : 0, listH = list.length ? Math.min(list.length * 22, (end - top) * 0.24) : 0;
    const headH = end - (top + 38) - offerH - pic - listH - (offerH ? 10 : 0) - (pic ? 10 : 0) - (listH ? 10 : 0);
    s.text('headline', d.headline, { face: d.face, x, y: top + 38, w, h: headH, max: 76, min: 12, fg: on, bg: d.main, lh: d.face === 'poster' ? 1.12 : 1.05, v: 'middle' });
    let y = top + 38 + headH + 10;
    if (pic) { s.picture('photo', -BLEED, y, W + 2 * BLEED, pic, 'cover'); y += pic + 10; }
    if (offerH) { offerCard(s, d, x, y, w, offerH, d.accent); y += offerH + 10; }
    points(s, list, x, y, w, listH, on, d.main, on);
    if (fine) s.text('small print', d.fine, { face: 'text', x, y: footY - fine - 2, w, h: fine, max: 6.5, min: 5, fg: on, bg: d.main, lh: 1.15 });
    s.rect(x, footY - 1, w, 0.8, on, 0, 0.35);
    foot(s, d, footY, footH, on, d.main);
    return;
  }
  if (d.style === 'frame') {
    s.band(0, H, d.main);
    const m = SAFE * 0.72, ink = readable(d.main);
    s.rect(m, m, W - 2 * m, H - 2 * m, PAPER, 14);
    const ix = x + 6, iw = w - 12;
    brand(s, d, ix, top, iw, 30, INK, PAPER, 'center');
    const r = photo ? 0 : Math.min(62, H * 0.085), pic = photo ? tight * Math.min(H * 0.2, (end - top) * 0.34) : 0, offerH = d.offer.trim() ? Math.max(56, H * 0.115) : 0, listH = list.length ? Math.min(list.length * 21, (end - top) * 0.24) : 0;
    let y = top + 38;
    if (pic) { s.picture('photo', m, y, W - 2 * m, pic, 'cover'); y += pic + 8; }
    else { s.shapes.push({ t: 'path', d: 'M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0Z', x: W / 2, y: y + r / 2 + 2, s: r / 2 + 2, fill: d.main }); s.icon(d.industry, W / 2 - r * 0.29, y + 2 + r * 0.21, r * 0.58, on, 1.8); y += r + 12; }
    const headH = end - y - offerH - listH - (offerH ? 10 : 0) - (listH ? 12 : 0);
    s.text('headline', d.headline, { face: d.face, x: ix, y, w: iw, h: headH, max: 50, min: 12, fg: ink, bg: PAPER, align: 'center', v: 'middle', lh: d.face === 'poster' ? 1.14 : 1.08 });
    y += headH + 10;
    if (offerH) { offerCard(s, d, ix, y, iw, offerH, d.accent); y += offerH + 12; }
    points(s, list, ix + 4, y, iw - 8, listH, INK, PAPER, ink);
    if (fine) s.text('small print', d.fine, { face: 'text', x: ix, y: footY - fine - 2, w: iw, h: fine, max: 6.5, min: 5, fg: INK, bg: PAPER, lh: 1.15, align: 'center' });
    s.rect(ix, footY - 1, iw, 0.8, INK, 0, 0.2);
    foot(s, d, footY, footH - 4, INK, PAPER, 6);
    return;
  }
  // band and slant: colour or a photo on top, paper under it
  const slant = d.style === 'diagonal', tint = readable(d.main), offerH = d.offer.trim() ? Math.max(48, H * 0.1) : 0;
  // the top part gives way to what has to fit under it
  const under = (offerH ? offerH * (slant ? 1 : 0.76) + 11 : 0) + list.length * 19 + (slant ? 16 : 0);
  let tilt = slant ? Math.min(26, H * 0.033) : 0;
  const split = Math.max(top + 38 + (photo ? 78 : 60), Math.min(Math.round(H * 0.56), end - under - tilt));
  if (split + tilt > end) tilt = 0;
  s.band(0, H, PAPER);
  s.poly([[-BLEED, -BLEED], [W + BLEED, -BLEED], [W + BLEED, split - tilt], [-BLEED, split + tilt]], d.main);
  if (slant) s.poly([[-BLEED, split + tilt], [W + BLEED, split - tilt], [W + BLEED, split - tilt + 9], [-BLEED, split + tilt + 9]], d.accent);
  const headTop = top + 38;
  if (photo) {
    const ph = tight * Math.min(H * 0.21, (split - headTop) * 0.62), y = slant ? headTop : split - ph;
    s.picture('photo', -BLEED, y, W + 2 * BLEED, ph, 'cover');
    s.text('headline', d.headline, { face: d.face, x, y: slant ? headTop + ph + 8 : headTop, w, h: slant ? split - tilt - headTop - ph - 14 : split - ph - headTop - 8, max: 52, min: 12, fg: on, bg: d.main, v: 'middle', lh: d.face === 'poster' ? 1.14 : 1.06 });
  } else {
    s.icon(d.industry, W * 0.42, split - H * 0.31, W * 0.62, on, 1.2, 0.13);
    s.text('headline', d.headline, { face: d.face, x, y: headTop, w, h: split - headTop - (slant ? tilt + 8 : 26), max: 60, min: 12, fg: on, bg: d.main, v: 'middle', lh: d.face === 'poster' ? 1.14 : 1.05 });
  }
  brand(s, d, x, top, w, 30, on, d.main, 'left');
  let y = split + tilt + (slant ? 16 : 12);
  if (d.offer.trim()) {
    if (!slant) y = split - offerH * (photo ? 0.28 : 0.24);
    offerCard(s, d, x, y, w, offerH, d.accent); y += offerH + 11;
  }
  points(s, list, x, y, w, end - y, INK, PAPER, tint);
  if (fine) s.text('small print', d.fine, { face: 'text', x, y: footY - fine - 2, w, h: fine, max: 6.5, min: 5, fg: INK, bg: PAPER, lh: 1.15 });
  s.rect(x, footY - 1, w, 0.8, INK, 0, 0.2);
  foot(s, d, footY, footH, INK, PAPER);
}

function back(s: Sheet, d: Design) {
  const { w: W, h: H } = s, x = SAFE + 2, w = W - 2 * x, on = onColour(d.main), hang = d.slot === 'door_hanger', tint = readable(d.main), list = listOf(d);
  const top = hang ? HOLE.y + HOLE.r + 8 : SAFE + 4, headEnd = top + Math.min(96, H * 0.14), footH = Math.min(1.45 * IN, H * 0.17), footY = H - SAFE - footH, coupon = d.code.trim() || d.offer.trim() ? Math.max(74, H * 0.12) : 0;
  s.band(0, H, PAPER);
  s.band(0, headEnd, d.main);
  s.band(headEnd, 5, d.accent);
  s.text('back title', d.backTitle, { face: d.face, x, y: top, w, h: headEnd - top - 8, max: 34, min: 12, fg: on, bg: d.main, v: 'middle', lh: 1.1 });
  let y = headEnd + 18;
  const end = footY - 14 - (coupon ? coupon + 12 : 0);
  if (d.backText.trim()) y += s.text('back text', d.backText, { face: 'text', x, y, w, h: list.length ? (end - y) * 0.5 : end - y, max: 12, min: 7.5, fg: INK, bg: PAPER, lh: 1.42 }) + 12;
  points(s, list, x, y, w, end - y, INK, PAPER, tint);
  if (coupon) {
    const cy = footY - 14 - coupon;
    s.shapes.push({ t: 'path', d: dashes(x, cy, w, coupon), x: 0, y: 0, s: 1, stroke: tint, sw: 1.4 });
    s.rect(x + 13, cy - 7, 16, 14, PAPER); s.icon('_cut', x + 15, cy - 6, 12, tint, 2);
    s.text('coupon', d.offer, { face: d.face, x: x + 12, y: cy + 9, w: w - 24, h: coupon - (d.code.trim() ? 34 : 18), max: 24, min: 9, fg: INK, bg: PAPER, align: 'center', v: 'middle', lh: 1.12 });
    if (d.code.trim()) s.text('offer code', `Use code ${d.code.trim()}`, { face: 'strong', x: x + 12, y: cy + coupon - 23, w: w - 24, h: 14, max: 11, min: 7, fg: tint, bg: PAPER, align: 'center', lh: 1.15 });
  }
  s.band(footY - 7, H - footY + 7, d.main);
  foot(s, d, footY, footH, on, d.main);
}
function dashes(x: number, y: number, w: number, h: number): string {
  let d = ''; const n = (v: number) => Math.round(v * 100) / 100;
  for (const [x0, y0, x1, y1] of [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]] as const) {
    const len = Math.hypot(x1 - x0, y1 - y0), k = Math.round(len / 8) * 2 + 1;
    for (let i = 0; i < k; i += 2) d += `M${n(x0 + (x1 - x0) * i / k)} ${n(y0 + (y1 - y0) * i / k)}L${n(x0 + (x1 - x0) * (i + 1) / k)} ${n(y0 + (y1 - y0) * (i + 1) / k)}`;
  }
  return d;
}

/** The one or two sides of a design. */
export function layout(d: Design, faces: Faces, pics: Pictures = {}): Side[] {
  const z = SIZES.find((s) => s.id === d.size) ?? SIZES[2];
  const draw = (paint: (s: Sheet, d: Design) => void): Side => { const s = new Sheet(z.w, z.h, faces, pics); paint(s, d); return { w: z.w, h: z.h, shapes: s.shapes, texts: s.texts, qr: s.qr, pictures: s.pictures }; };
  return d.back ? [draw(front), draw(back)] : [draw(front)];
}

// ---- print checks
export interface Check { level: 'stop' | 'warn' | 'ok'; text: string }
/** What a print shop would stop on, in plain words. "stop" must be fixed before the file is attached to a request. */
export function printChecks(d: Design, sides: Side[]): Check[] {
  const out: Check[] = [], seen = new Set<string>(), add = (level: Check['level'], text: string) => { if (!seen.has(text)) { seen.add(text); out.push({ level, text }); } };
  if (!d.headline.trim()) add('stop', 'Add a headline.');
  if (!d.business.trim()) add('stop', 'Add your business name.');
  if (!d.phone.trim() && !d.web.trim()) add('stop', 'Add a phone number or a web address, so people can reach you.');
  let clear = true, big = true, inside = true;
  for (const s of sides) {
    for (const t of s.texts) {
      if (!t.fits) add('stop', `Too many words: the ${t.what} does not fit its space. Shorten it.`);
      if (contrast(t.fg, t.bg) < 4.5) { clear = false; add('stop', `The ${t.what} is hard to read on that colour. Pick a darker or lighter colour.`); }
      if (t.size < 6) { big = false; add('warn', `The ${t.what} prints very small. Shorten it so it can be larger.`); }
      const hole = d.slot === 'door_hanger' && Math.hypot(Math.max(t.x - s.w / 2, 0, s.w / 2 - t.x - t.w), Math.max(t.y - HOLE.y, 0, HOLE.y - t.y - t.h)) < HOLE.r;
      if (t.x < SAFE - 0.5 || t.x + t.w > s.w - SAFE + 0.5 || t.y < SAFE - 0.5 || t.y + t.h > s.h - SAFE + 1 || hole) { inside = false; add('stop', `The ${t.what} is too close to the cut. Shorten it.`); }
    }
    for (const p of s.pictures) if (p.dpi < 150) add('warn', `Your ${p.id} may print blurry (${p.dpi} dots an inch, 300 is best). Use a larger picture.`);
    if (s.qr && s.qr.size < 0.8 * IN) add('warn', 'The QR code is small. Shorten the web address or pick a larger size.');
  }
  if (contrast(d.main, d.accent) < 1.35) add('warn', 'Your two colours look alike, so the offer does not stand out.');
  if (!sides.some((s) => s.qr)) add('warn', 'Add a web address and we add a QR code that people can scan.');
  if (clear) add('ok', 'Colours are easy to read');
  if (inside) add('ok', 'Words are clear of the cut line');
  if (big) add('ok', 'Text is large enough to print');
  return out;
}

// ---- the picture for a screen
const n2 = (v: number) => Math.round(v * 100) / 100;
/** One side as an SVG drawing, cut at the trim line. `src` gives the address of a picture. guides shows the hole and the safe line. */
export function toSvg(side: Side, src: Partial<Record<PictureId, string>>, o: { title: string; id?: string; guides?: boolean; hole?: boolean }): string {
  const id = o.id ?? 's', esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const body = side.shapes.map((s, i) => {
    const op = 'o' in s && s.o !== undefined ? ` opacity="${s.o}"` : '';
    if (s.t === 'rect') return `<rect x="${n2(s.x)}" y="${n2(s.y)}" width="${n2(s.w)}" height="${n2(s.h)}"${s.r ? ` rx="${s.r}"` : ''} fill="${s.fill}"${op}/>`;
    if (s.t === 'path') return `<path transform="translate(${n2(s.x)} ${n2(s.y)}) scale(${Math.round(s.s * 1e6) / 1e6})" d="${s.d}" ${s.stroke ? `fill="none" stroke="${s.stroke}" stroke-width="${s.sw}" stroke-linecap="round" stroke-linejoin="round"` : `fill="${s.fill}"`}${op}/>`;
    const href = src[s.id]; if (!href) return '';
    return `<clipPath id="${id}c${i}"><rect x="${n2(s.x)}" y="${n2(s.y)}" width="${n2(s.w)}" height="${n2(s.h)}"/></clipPath><image href="${esc(href)}" x="${n2(s.x)}" y="${n2(s.y)}" width="${n2(s.w)}" height="${n2(s.h)}" preserveAspectRatio="xMidYMid ${s.fit === 'cover' ? 'slice' : 'meet'}" clip-path="url(#${id}c${i})"/>`;
  }).join('');
  const hole = o.hole ? `<circle cx="${side.w / 2}" cy="${HOLE.y}" r="${HOLE.r - 6}" fill="#EDEBE6" stroke="#8A857E" stroke-width="1" stroke-dasharray="4 3"/>` : '';
  const guide = o.guides ? `<rect x="${SAFE}" y="${SAFE}" width="${side.w - 2 * SAFE}" height="${side.h - 2 * SAFE}" fill="none" stroke="#D6246E" stroke-width="0.8" stroke-dasharray="4 3"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side.w} ${side.h}" role="img" aria-label="${esc(o.title)}">${body}${hole}${guide}</svg>`;
}
