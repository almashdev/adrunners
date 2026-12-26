// Documents to sign (0143, REQ-112). The places, the PDFs and the page are the kit's own tests; here: the phone app says what the
// site says, and an upload of ours goes through the kit part from the places to the signed copy.
import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { fillKnown, findFields, STATE_WORD } from '@almash/kit/sign-docs';
import { readPages, type PdfDoc } from '@almash/kit/sign-docs/pdf-view';
import { openUpload, sentPdf } from '@almash/kit/sign-docs/stamp';
import { SIGN_WORDS, signWords } from '@/features/documents/words';
import * as phone from '../../apps/adrunners-native/src/screens/staff/ops/documents';
import { agreementPdfFile } from '../fixtures/pdf';

const open = (b: Uint8Array) => getDocument({ data: new Uint8Array(b), isEvalSupported: false, verbosity: 0 }).promise as unknown as Promise<PdfDoc>;

describe('documents to sign', () => {
  it('uses the same words in the phone app', () => { expect(phone.STATE_WORD).toEqual(STATE_WORD); expect(phone.PARTY_WORD).toEqual(SIGN_WORDS.party); });
  it('tells each role whom it finds', () => { expect(signWords('sales').find).toBe('an advertiser'); expect(signWords('ops').find).toBe('a distributor or print partner'); expect(signWords('admin').find).toMatch(/advertiser, distributor/); });
  it('prints what is ours on the PDF before it goes out', async () => {
    const file = await agreementPdfFile();
    expect((await openUpload(file)).pages).toBe(2);
    const fields = fillKnown(findFields(await readPages(await open(file))), { email: 'sam@example.test', business: 'Sample Plumbing' });
    expect(fields.filter((f) => f.who === 'us').map((f) => f.value)).toEqual(['Sample Plumbing', 'sam@example.test']);
    const [page] = await readPages(await open(await sentPdf(file, fields, new Date('2027-01-05T15:00:00Z'))));
    expect(page!.items.map((i) => i.str)).toEqual(expect.arrayContaining(['Sample Plumbing', 'sam@example.test']));
  });
});
