// Documents to sign (0111): the places found in a PDF, what is filled in for staff, what a saved place may hold, and the PDFs.
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { fillKnown, findFields, onPage, KIND_WORD, notPrintable, PARTY_WORD, problems, readFields, STATE_WORD, type Field } from '@/features/documents/model';
import { readPages, type PdfDoc } from '@/features/documents/pdf-view';
import { openUpload, sentPdf, signedPages, smallEnough } from '@/features/documents/stamp';
import * as phone from '../../apps/adrunners-native/src/screens/staff/ops/documents';
import { agreementPdfFile } from '../fixtures/pdf';

const open = (b: Uint8Array) => getDocument({ data: new Uint8Array(b), isEvalSupported: false, verbosity: 0 }).promise as unknown as Promise<PdfDoc>;
const AT = new Date('2027-01-05T15:00:00Z');
const place = (p: Partial<Field>): Field => ({ id: 'f1', kind: 'text', who: 'signer', page: 1, x: 0.2, y: 0.4, w: 0.3, h: 0.03, ...p });

describe('finding the places', () => {
  it('finds the form fields and the lines, names them and knows their kind', async () => {
    const got = findFields(await readPages(await open(await agreementPdfFile())));
    expect(got.map((f) => [f.page, f.kind, f.label])).toEqual([[1, 'text', 'business name'], [1, 'check', 'own vehicle'], [1, 'text', 'Email'], [1, 'text', 'Home address'], [1, 'signature', 'Signature'], [1, 'date', 'Date'], [2, 'initials', 'Initials']]);
    expect(new Set(got.map((f) => f.id)).size).toBe(7);
    expect(readFields(got)).toEqual(got);
  });
  it('fills in what we know as ours, and leaves the rest', async () => {
    const got = fillKnown(findFields(await readPages(await open(await agreementPdfFile()))), { email: 'sam@example.test', business: 'Sample Plumbing' });
    expect(got.filter((f) => f.who === 'us').map((f) => f.value)).toEqual(['Sample Plumbing', 'sam@example.test']);
    expect(got.find((f) => f.label === 'Home address')).toMatchObject({ who: 'signer', required: true });
  });
  it('finds a caption under its line, and a label with room beside it', () => {
    const item = (str: string, x: number, y: number, w: number) => ({ str, x, y, w, h: 10 });
    const got = findFields([{ w: 600, h: 800, items: [item('______________', 60, 300, 140), item('Signature', 60, 286, 50), item('Print name:', 60, 200, 60), item('Date signed 5 May', 60, 100, 90)] }]);
    expect(got.map((f) => f.kind)).toEqual(['signature', 'name']);
  });
});

describe('places as they are saved', () => {
  it('stay inside the page and hold known keys only', () => {
    expect(onPage(place({ x: 0.9, y: -1 }))).toMatchObject({ x: 0.7, y: 0 });
    expect(readFields([{ ...place({ value: 'not kept' }), extra: 1 }])).toEqual([place({ required: true })]);
    expect(readFields([place({ kind: 'signature', who: 'us' })])?.[0]?.who).toBe('signer');
    for (const bad of ['x', [null], [{ ...place({}), id: 'A B' }], [{ ...place({}), kind: 'toString' }], [{ ...place({}), x: '1' }]]) expect(readFields(bad)).toBeNull();
  });
  it('says what stops the sending', () => {
    expect(problems([])).toEqual(['Add a place for the signature.']);
    expect(problems([place({ kind: 'signature' }), place({ id: 'f2', who: 'us' })])[0]).toMatch(/^One place of ours is empty/);
    expect(problems([place({ kind: 'signature' })])).toEqual([]);
  });
  it('refuses a letter the PDF cannot print', () => { expect(notPrintable('Zoë O\u2019Neil')).toBeNull(); expect(notPrintable('Łukasz')).toBe('Ł'); });
  it('uses the same words in the phone app', () => { expect(phone.STATE_WORD).toEqual(STATE_WORD); expect(phone.PARTY_WORD).toEqual(PARTY_WORD); expect(Object.keys(KIND_WORD)).toHaveLength(6); });
});

describe('the PDFs', () => {
  const fields = [place({ id: 'u', who: 'us', value: 'Sample Plumbing' }), place({ id: 'a', y: 0.5 }), place({ id: 's', kind: 'signature', y: 0.6, h: 0.05 }), place({ id: 'd', kind: 'date', y: 0.7 }), place({ id: 'c', kind: 'check', y: 0.8, w: 0.03 })];
  const signed = { name: 'Sam Sample', signedName: 'Sam Sample', date: 'January 5, 2027', answers: { a: '12 King St', c: 'yes' }, at: AT, title: 'Sample' };
  // the value sits in its place as the page is seen, also when the page is turned or cropped
  for (const turn of [0, 90, 180, 270]) it(`prints each value in its place, page turned ${turn}`, async () => {
    const pdf = await signedPages(await sentPdf(await agreementPdfFile({ turn }), fields, AT), fields, signed);
    const [page] = await readPages(await open(pdf));
    for (const [text, id] of [['Sample Plumbing', 'u'], ['12 King St', 'a'], ['Sam Sample', 's'], ['January 5, 2027', 'd']] as const) {
      const it = page!.items.find((i) => i.str === text)!, f = fields.find((x) => x.id === id)!;
      expect(it, text).toBeDefined();
      expect(it.x / page!.w).toBeCloseTo(f.x, 2);
      const down = 1 - it.y / page!.h;
      expect(down).toBeGreaterThan(f.y); expect(down).toBeLessThan(f.y + f.h);
    }
    expect(page!.widgets).toEqual([]);
  });
  it('follows a cropped page', async () => {
    const doc = await PDFDocument.load(await agreementPdfFile());
    doc.getPage(0).setCropBox(100, 100, 400, 500);
    const [page] = await readPages(await open(await sentPdf(await doc.save(), fields, AT)));
    const it = page!.items.find((i) => i.str === 'Sample Plumbing')!;
    expect(page!.w).toBe(400); expect(it.x / 400).toBeCloseTo(0.2, 2);
  });
  it('makes the same bytes from the same input, so a repeated job files the same copy', async () => {
    const sent = await sentPdf(await agreementPdfFile(), fields, AT);
    expect(Buffer.from(await signedPages(sent, fields, signed)).equals(Buffer.from(await signedPages(sent, fields, signed)))).toBe(true);
  });
  it('refuses words that do not fit and a file that is not a PDF', async () => {
    const sent = await sentPdf(await agreementPdfFile(), fields, AT);
    await expect(signedPages(sent, fields, { ...signed, answers: { a: 'a very long answer '.repeat(20).trim() } })).rejects.toThrow(/does not fit/);
    await expect(openUpload(Buffer.from('%PDF-1.7 broken'))).rejects.toThrow(/could not be read|no pages/);
    expect(await openUpload(await agreementPdfFile())).toEqual({ pages: 2 });
    // a small file that unpacks to a very large one, and packing we cannot measure
    const packed = (dict: string, body: Buffer) => Buffer.concat([Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /ObjStm ${dict} >>\nstream\n`), body, Buffer.from('\nendstream\nendobj\n')]);
    expect(smallEnough(packed('/Filter /FlateDecode', deflateSync(Buffer.alloc(1000))))).toBe(true);
    expect(smallEnough(packed('/Filter /FlateDecode', deflateSync(Buffer.alloc(30 << 20))))).toBe(false);
    expect(smallEnough(packed('/Filter [/FlateDecode /FlateDecode]', deflateSync(Buffer.alloc(10))))).toBe(false);
    await expect(openUpload(packed('/Filter /LZWDecode', Buffer.alloc(9)))).rejects.toThrow(/packed in a way/);
  });
  it('sends no link, file or action that was hidden in the upload', async () => {
    const doc = await PDFDocument.create(), pg = doc.addPage([612, 792]), c = doc.context;
    const note = (o: Record<string, unknown>) => c.register(c.obj({ Type: 'Annot', Rect: [10, 10, 90, 40], ...o } as never));
    pg.node.set(PDFName.of('Annots'), c.obj([note({ Subtype: 'Link', A: { S: 'URI' } }), note({ Subtype: 'FileAttachment' }), note({ Subtype: 'Highlight', A: { S: 'JavaScript' } })]));
    pg.node.set(PDFName.of('AA'), c.obj({ O: { S: 'JavaScript' } }));
    const out = await PDFDocument.load(await sentPdf(new Uint8Array(await doc.save()), [], AT)), notes = out.getPage(0).node.lookup(PDFName.of('Annots'), PDFArray);
    expect(out.getPage(0).node.has(PDFName.of('AA'))).toBe(false);
    expect(notes.size()).toBe(1);
    expect([String(notes.lookup(0, PDFDict).lookup(PDFName.of('Subtype'))), notes.lookup(0, PDFDict).has(PDFName.of('A'))]).toEqual(['/Highlight', false]);
  });
});
