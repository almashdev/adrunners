import 'server-only';
import { deflateSync } from 'node:zlib';
import { qrRows } from '@/features/design/engine';
import { scanLink } from './results';

// A booking's QR code as a print file (null while our web address is being set up): black on white with the four-square quiet edge a phone camera needs.
const EDGE = 4;

/** A black and white PNG, written by hand: one bit a pixel, no image library. */
function png(rows: boolean[][], cell: number): Uint8Array {
  const n = (rows.length + 2 * EDGE) * cell, line = Math.ceil(n / 8) + 1, raw = Buffer.alloc(line * n, 0xff);
  for (let y = 0; y < n; y++) {
    raw[y * line] = 0;
    for (let x = 0; x < n; x++) if (rows[Math.floor(y / cell) - EDGE]?.[Math.floor(x / cell) - EDGE]) raw[y * line + 1 + (x >> 3)]! &= ~(0x80 >> (x & 7));
  }
  const table = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]); let c = 0xffffffff;
    for (const b of body) c = table[(c ^ b) & 255]! ^ (c >>> 8);
    const len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 1;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export async function qrFile(code: string, format: 'svg' | 'png' | 'pdf'): Promise<{ type: string; body: string | Uint8Array } | null> {
  const link = await scanLink(code);
  if (!link) return null;
  const rows = qrRows(link), n = rows.length + 2 * EDGE;
  if (format === 'png') return { type: 'image/png', body: png(rows, Math.ceil(1500 / n)) };
  if (format === 'svg') {
    const d = rows.flatMap((r, y) => r.map((on, x) => (on ? `M${x + EDGE} ${y + EDGE}h1v1h-1z` : ''))).join('');
    return { type: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="288" height="288" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>` };
  }
  const { PDFDocument, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create(), side = 216, cell = side / n, page = doc.addPage([side, side]);
  doc.setTitle(`QR code ${code}`); doc.setAuthor('AdRunners');
  page.drawRectangle({ x: 0, y: 0, width: side, height: side, color: rgb(1, 1, 1) });
  // one bar per run of dark squares, so no hairlines show between them
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let e = x; while (r[e + 1]) e++; page.drawRectangle({ x: (x + EDGE) * cell, y: side - (y + EDGE + 1) * cell, width: (e - x + 1) * cell, height: cell + 0.02, color: rgb(0, 0, 0) }); x = e; } });
  return { type: 'application/pdf', body: await doc.save() };
}
