import { stop } from '@almash/kit/time';
import 'server-only';
import { CONTACT_US } from '@/lib/site-types';
import { monthWords, statementLine, statementTotals, type MonthStatement } from '@/features/partner/copy';
import type { Field } from '@almash/kit/sign-docs';
import type { Invoice } from './account';
import type { DeliveryProofData } from '@/features/routes/model';

// Receipts, invoices and the card dispute kit as PDF, made on request from one database read (no file is stored: the
// signed terms copy has its own stored PDF). pdf-lib is loaded only when a PDF is asked for. Text is plain Helvetica, so
// anything outside Latin-1 is replaced before it is drawn.

const clean = (v: unknown): string => String(v ?? '').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7e -ÿ]/g, '?');
const money = (c: unknown): string => (typeof c === 'number' ? `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '');
const when = (v: unknown): string => (typeof v === 'string' && v ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00Z` : v).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: /^\d{4}-\d{2}-\d{2}$/.test(v) ? 'UTC' : 'America/Toronto' }) : '');

type Row = [string, string];
interface Section { title: string; rows?: Row[]; lines?: string[]; points?: Array<[number, number]>; photos?: Array<{ bytes: Uint8Array; line: string }> }

/** A small document writer: a title block, then sections of label and value rows or plain lines, flowing over pages. */
async function write(title: string, sub: string, sections: Section[], foot: string, /** gets the page and the height (from the top) of a row to sign */ sign?: { page: number; y: number }): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 54, LH = 15;
  let page = doc.addPage([W, H]), y = H - M;
  const ink = rgb(0.07, 0.07, 0.07), mid = rgb(0.4, 0.4, 0.4);
  const room = (n: number) => { if (y - n < M + 20) { page = doc.addPage([W, H]); y = H - M; } };
  const text = (t: string, x: number, size: number, f = font, color = ink) => page.drawText(clean(t), { x, y, size, font: f, color });
  const wrap = (t: string, width: number, size: number): string[] => {
    const out: string[] = []; let line = '';
    for (const w of clean(t).split(/\s+/)) {
      const next = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) > width && line) { out.push(line); line = w; } else line = next;
    }
    if (line) out.push(line);
    return out.length ? out : [''];
  };
  text(title, M, 20, bold); y -= 24;
  text(sub, M, 10, font, mid); y -= 26;
  for (const s of sections) {
    room(40);
    text(s.title, M, 12, bold); y -= 6;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: rgb(0.8, 0.8, 0.8) }); y -= LH;
    for (const [k, v] of s.rows ?? []) {
      const parts = wrap(v, W - M * 2 - 170, 10);
      room(LH * parts.length);
      text(k, M, 10, font, mid);
      parts.forEach((p, i) => { page.drawText(clean(p), { x: M + 170, y: y - i * LH, size: 10, font: bold, color: ink }); });
      y -= LH * parts.length;
    }
    for (const l of s.lines ?? []) { for (const p of wrap(l, W - M * 2, 10)) { room(LH); text(p, M, 10); y -= LH; } }
    if (s.points?.length) {
      const S = 200; room(S + 10); const top = y + 8;
      page.drawRectangle({ x: M, y: top - S, width: S, height: S, color: rgb(0.96, 0.95, 0.93), borderColor: rgb(0.88, 0.87, 0.85), borderWidth: 0.6 });
      for (const [px, py] of s.points) page.drawCircle({ x: M + (px / 100) * S, y: top - (py / 100) * S, size: 4, color: rgb(0.09, 0.45, 0.68), opacity: 0.75 });
      y = top - S - 6;
    }
    // two photos a row, each inside the same box
    const BW = (W - M * 2 - 16) / 2, BH = 170;
    for (let i = 0; i < (s.photos ?? []).length; i += 2) {
      room(BH + 24);
      for (const [j, ph] of s.photos!.slice(i, i + 2).entries()) {
        const img = await doc.embedJpg(ph.bytes), k = Math.min(BW / img.width, BH / img.height), x = M + j * (BW + 16);
        page.drawImage(img, { x, y: y + 8 - img.height * k, width: img.width * k, height: img.height * k });
        page.drawText(clean(ph.line), { x, y: y - BH - 4, size: 8, font, color: mid });
      }
      y -= BH + 24;
    }
    y -= 12;
  }
  if (sign) {
    room(70);
    y -= 34;
    for (const [x, w, label] of [[M, 200, 'Signature'], [270, 160, 'Name'], [446, 112, 'Date']] as const) {
      page.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness: 0.6, color: mid });
      page.drawText(label, { x, y: y - 12, size: 8, font, color: mid });
    }
    sign.page = doc.getPageCount(); sign.y = H - y - 31;
  }
  for (const p of doc.getPages()) p.drawText(clean(foot), { x: M, y: 30, size: 8, font, color: mid });
  return doc.save();
}

/** The program terms of distributors (0220) with the places to sign at the end. A line that starts with ## is a heading. */
export async function programTermsPdf(body: string, version: number): Promise<{ bytes: Uint8Array; pages: number; fields: Field[] }> {
  const sections: Section[] = [];
  for (const line of body.split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (line.startsWith('## ') || !sections.length) sections.push({ title: line.replace(/^#+\s*/, ''), lines: [] });
    else sections.at(-1)!.lines!.push(line);
  }
  const at = { page: 1, y: 0 };
  const bytes = await write('Program terms for distributors', `AdRunners, version ${version}`, sections, `AdRunners program terms, version ${version}`, at);
  const box = (id: string, kind: Field['kind'], x: number, w: number, label: string): Field => ({ id, kind, who: 'signer', n: 0, page: at.page, x: x / 612, y: at.y / 792, w: w / 612, h: 30 / 792, label, required: true });
  return { bytes, pages: at.page, fields: [box('sign', 'signature', 54, 200, 'Signature'), box('name', 'name', 270, 160, 'Name'), box('day', 'date', 446, 112, 'Date')] };
}

interface Receipt {
  business: { name: string; origin: string; support_email: string; hst_number: string | null }; number: string; issued: string; status: 'paid' | 'due';
  to: { business: string | null; name: string | null; email: string | null }; area: string | null; run_date: string | null; slot_type: string | null; quantity: number | null;
  base_cents: number | null; bundle_cents: number; late_cents: number; promo_cents: number; reward_cents: number; quote_cents: number; tax_cents: number; total_cents: number; paid_cents: number; balance_cents: number | null;
  payments: Array<{ at: string; method: string; cents: number }>; refunded_cents: number;
}
const METHOD: Record<string, string> = { card: 'Card', etransfer: 'e-Transfer', cheque: 'Cheque', cash: 'Cash', bank: 'Bank transfer', gift_card: 'Gift card', other: 'Other' };

export function receiptPdf(r: Receipt): Promise<Uint8Array> {
  const lines: Row[] = [['Slot', [r.slot_type, r.quantity ? `${r.quantity.toLocaleString('en-CA')} pieces` : ''].filter(Boolean).join(', ')], ['Area', r.area ?? ''], ['Run date', when(r.run_date)]];
  const price: Row[] = [];
  if (r.base_cents) price.push(['Slot price', money(r.base_cents)]);
  if (r.bundle_cents) price.push(['Bundle saving', `-${money(r.bundle_cents)}`]);
  if (r.late_cents) price.push(['Late-booking fee', money(r.late_cents)]);
  if (r.reward_cents) price.push(['Repeat advertiser saving', `-${money(r.reward_cents)}`]);
  if (r.promo_cents) price.push(['Discount code', `-${money(r.promo_cents)}`]);
  price.push(['Subtotal', money(r.quote_cents)], ['HST', money(r.tax_cents)], ['Total', money(r.total_cents)]);
  const paid: Row[] = r.payments.map((p) => [`${when(p.at)}, ${METHOD[p.method] ?? p.method}`, money(p.cents)]);
  if (r.refunded_cents) paid.push(['Refunded', money(r.refunded_cents)]);
  // no balance: staff booked it with a part on record, and the rest may have come another way
  if (r.balance_cents !== null) paid.push([r.status === 'paid' ? 'Balance' : 'Balance due', money(r.balance_cents)]);
  return write(r.status === 'paid' ? `Receipt ${r.number}` : `Invoice ${r.number}`, `${r.business.name}, ${r.business.origin.replace(/^https?:\/\//, '')}${r.business.hst_number ? `, HST ${r.business.hst_number}` : ''}`, [
    { title: 'Billed to', rows: [['Business', r.to.business ?? ''], ['Contact', r.to.name ?? ''], ['Email', r.to.email ?? ''], ['Issued', when(r.issued)]] },
    { title: 'Your slot', rows: lines }, { title: 'Price', rows: price }, { title: r.status === 'paid' ? 'Paid' : 'Payments', rows: paid }
  ], `${r.business.name}. Questions? Write to ${r.business.support_email || CONTACT_US}`);
}

/** An invoice to anyone (0195): its lines, HST, and what is paid and open. */
export function invoicePdf(i: Invoice & { hst_number: string | null }, b: { name: string; origin: string; support_email: string }): Promise<Uint8Array> {
  const paid = i.status === 'paid';
  return write(`${paid ? 'Receipt' : 'Invoice'} ${i.number}${i.status === 'void' ? ', void' : ''}`, `${b.name}, ${b.origin.replace(/^https?:\/\//, '')}${i.hst_number ? `, HST ${i.hst_number}` : ''}`, [
    { title: 'Billed to', rows: ([['Name', i.bill_to], ['Contact', i.contact_name ?? ''], ['Email', i.email ?? ''], ['Address', i.address ?? ''], ['Sent', when(i.sent_at)], ['Due', when(i.due_on)], ['Paid', when(i.paid_at)]] as Row[]).filter((r) => r[1]) },
    { title: 'For', rows: i.lines.map((l): Row => [money(l.cents), l.quantity === 1 ? l.label : `${l.label}: ${l.quantity.toLocaleString('en-CA')} at ${money(l.unit_cents)}`]) },
    { title: 'Total', rows: [['Subtotal', money(i.subtotal_cents)], [`HST ${i.tax_rate_bp / 100}%`, money(i.tax_cents)], ['Total', money(i.total_cents)], ...(i.paid_cents ? [['Paid', money(i.paid_cents)] as Row] : []), ...(i.status === 'open' ? [['Left to pay', money(i.owed_cents)] as Row] : [])] },
    ...(i.note ? [{ title: 'Note', lines: i.note.split('\n') }] : [])
  ], `${b.name}. Questions? Write to ${b.support_email || CONTACT_US}`);
}

/** One month of a distributor (0207): the amounts, then each drop, tip and payment. */
export function statementPdf(s: MonthStatement & { name: string; status: string }, b: { name: string; origin: string; support_email: string }): Promise<Uint8Array> {
  return write(`Statement, ${monthWords(s.month)}${s.status === 'draft' ? ', draft' : ''}`, `${b.name}, ${b.origin.replace(/^https?:\/\//, '')}`, [
    { title: 'For', rows: [['Distributor', s.name], ['Month', monthWords(s.month)], ...(s.sent_at ? [['Sent', when(s.sent_at)] as Row] : [])] },
    { title: 'The month', rows: statementTotals(s).map(([k, v]): Row => [v, k]) },
    { title: 'Each drop, tip and payment', rows: s.lines.map((l): Row => { const [what, cents] = statementLine(l); return [`${when(l.on)}`, `${cents}: ${what}`]; }) }
  ], `${b.name}. Something does not match your count? Write to ${b.support_email || CONTACT_US}`);
}

export interface Kit {
  dispute: { id: string; status: string; amount_cents: number | null; reason: string | null; evidence_due_at: string | null };
  business: { name: string; origin: string; support_email: string };
  booking: null | { number: string; placed_at: string; status: string; paid_at: string | null; quote_cents: number | null; tax_cents: number | null; late_cents: number; paid_cents: number; quantity: number | null; area: string | null; run_date: string | null; slot_type: string | null;
    terms_version: string | null; terms_accepted_at: string | null; proof_status: string; artwork_status: string; advertiser_name: string | null; advertiser_email: string | null; advertiser_phone: string | null; business_name: string | null };
  signature: null | { signer_name: string; signed_at: string; method: string; ip: string | null; content_sha256: string; evidence_sha256: string; document_id: string | null };
  timeline: Array<{ at: string; from: string | null; to: string }>; artwork: Array<{ label: string | null; content_type: string; bytes: number; sha256: string; at: string; by: string }>;
  notices: Array<{ code: string; at: string; sent_at: string | null; texted: boolean }>; changes: Array<{ kind: string; status: string; refund_cents: number | null; at: string }>;
  fees: Array<{ kind: string; amount_cents: number; evidence_state: string; override_reason: string | null; evidence: Array<{ kind: string; note: string | null; at: string }> }>;
  payments: Array<{ kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; at: string }>;
}

/** The dispute kit: the booking, what the advertiser signed (with its hashes), the artwork they sent, the proof and every step
 *  of the order, the notices sent, the fees with their evidence and the payments, in one file for the card provider. */
export function disputeKitPdf(k: Kit): Promise<Uint8Array> {
  const b = k.booking;
  const sections: Section[] = [
    { title: 'The dispute', rows: [['Dispute', k.dispute.id], ['Status', k.dispute.status], ['Amount', money(k.dispute.amount_cents)], ['Reason', k.dispute.reason ?? ''], ['Answer due', when(k.dispute.evidence_due_at)]] }
  ];
  if (b) {
    sections.push({ title: 'The order', rows: [['Slot request', b.number], ['Placed', when(b.placed_at)], ['Paid', when(b.paid_at)], ['Slot', [b.slot_type, b.area, b.quantity ? `${b.quantity} pieces` : ''].filter(Boolean).join(', ')], ['Run date', when(b.run_date)],
      ['Quote with HST', money((b.quote_cents ?? 0) + (b.tax_cents ?? 0))], ['Late-booking fee', b.late_cents ? money(b.late_cents) : 'None'], ['Taken', money(b.paid_cents)], ['Status now', b.status], ['Proof', b.proof_status], ['Artwork', b.artwork_status]] });
    sections.push({ title: 'The advertiser', rows: [['Business', b.business_name ?? ''], ['Name', b.advertiser_name ?? ''], ['Email', b.advertiser_email ?? ''], ['Phone', b.advertiser_phone ?? '']] });
    const sig = k.signature;
    const agreed: Row[] = [['Terms version', b.terms_version ?? ''], ['Accepted', when(b.terms_accepted_at)]];
    if (sig) agreed.push(['Signed by', sig.signer_name], ['Signed', `${when(sig.signed_at)} (${sig.method})`], ['From address', sig.ip ?? ''], ['Text fingerprint (SHA-256)', sig.content_sha256], ['Signature record (SHA-256)', sig.evidence_sha256],
      ['Signed copy', sig.document_id ? 'Stored in the document store, same fingerprint' : 'Being filed']);
    sections.push({ title: 'The terms they agreed to', rows: agreed });
  }
  sections.push({ title: 'Artwork sent', lines: k.artwork.length ? k.artwork.map((a) => `${when(a.at)}: ${a.label ?? 'Artwork'} (${a.content_type}, ${Math.round(a.bytes / 1024)} KB, sent by the ${a.by}), SHA-256 ${a.sha256}`) : ['None on file.'] });
  sections.push({ title: 'What happened, in order', lines: k.timeline.length ? k.timeline.map((t) => `${when(t.at)}: ${t.from ? `${t.from} to ` : ''}${t.to}`) : ['No status changes.'] });
  sections.push({ title: 'Messages sent to the advertiser', lines: k.notices.length ? k.notices.map((n) => `${when(n.at)}: ${n.code.replace(/_/g, ' ')}${n.sent_at ? ', emailed' : ''}${n.texted ? ', texted' : ''}`) : ['None.'] });
  if (k.changes.length) sections.push({ title: 'Changes the advertiser asked for', lines: k.changes.map((c) => `${when(c.at)}: ${c.kind.replace(/_/g, ' ')}, ${c.status}${c.refund_cents ? `, refund ${money(c.refund_cents)}` : ''}`) });
  if (k.fees.length) sections.push({ title: 'Fees and their evidence', lines: k.fees.flatMap((f) => [`${f.kind.replace(/_/g, ' ')} ${money(f.amount_cents)}: evidence ${f.evidence_state}${f.override_reason ? ` (${f.override_reason})` : ''}`, ...f.evidence.map((e) => `   ${e.kind}${e.note ? `: ${e.note}` : ''}`)]) });
  sections.push({ title: 'Payments', lines: k.payments.length ? k.payments.map((p) => `${when(p.at)}: ${p.kind} by ${p.method}, ${p.status}, ${money(p.captured_cents || p.amount_cents)}${p.refunded_cents ? `, refunded ${money(p.refunded_cents)}` : ''}`) : ['None.'] });
  return write(`Dispute kit ${k.dispute.id}`, `${k.business.name}, ${k.business.origin.replace(/^https?:\/\//, '')}. Made ${stop(when(new Date().toISOString()))}`, sections, `${k.business.name}. Contact ${k.business.support_email || CONTACT_US}`);
}

/** The advertiser's delivery report (0086): doors, neighbourhoods and dates, the picture of where photos were taken (rounded, no
 *  addresses) and the photos staff picked. */
export function deliveryPdf(d: DeliveryProofData, photos: Array<{ bytes: Uint8Array; line: string }>, site: { origin: string; support_email: string }): Promise<Uint8Array> {
  const n = (v: number) => v.toLocaleString('en-CA'), span = (a: string, b: string) => (a === b ? when(a) : `${when(a)} to ${when(b)}`);
  const hoods: Row[] = d.hoods.map((h) => [h.hood, `${n(h.doors)} doors, ${span(h.first_on, h.last_on)}`]);
  if (d.other_doors > 0) hoods.push([d.hoods.length ? 'Rest of the area' : d.area ?? 'The area', `${n(d.other_doors)} doors`]);
  return write(`Delivery report ${d.number}`, `AdRunners, ${site.origin.replace(/^https?:\/\//, '')}`, [
    { title: 'Delivered', rows: [['Area', d.area ?? ''], ['Doors', n(d.doors)], ['Dates', span(d.first_on, d.last_on)], ['Photos on file', n(d.photo_count)]] },
    { title: 'By neighbourhood', rows: hoods },
    ...(d.points.length ? [{ title: 'Where photos were taken', lines: ['Each dot is rounded to about 100 metres. North is up.'], points: d.points }] : []),
    ...(photos.length ? [{ title: 'Photos from the run', photos }] : [])
  ], `AdRunners. Doors are the drops our team checked and confirmed. Questions? Write to ${site.support_email || CONTACT_US}`);
}
