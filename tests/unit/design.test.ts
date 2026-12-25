import { describe, expect, it } from 'vitest';
import { contrast, layout, onColour, printChecks, readable, SAFE, SIZES, STYLES, toSvg, type Design, type Faces } from '@/features/design/engine';
import glyphs from '@/features/design/glyphs.json';
import { readDesign, startDesign, TEMPLATES } from '@/features/design/model';
import { designPdf, designPreview, readJob } from '@/server/design';

const faces = glyphs as unknown as Faces;
const full = (id: string, keep: Partial<Design> = {}): Design => startDesign(id, { business: 'Rita Plumbing', phone: '905 555 0142', web: 'rita.example.test', offer: '$25 off this month', code: 'DOOR25', address: '12 Example St, Oakville', backText: 'We come to you.', ...keep });
// a 1 x 1 PNG
const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('hanger designer: one layout for the screen, the app and the print file', () => {
  it('every start design at every size and layout keeps its words inside the cut, readable and with a QR code', () => {
    for (const t of TEMPLATES) for (const size of SIZES) for (const style of STYLES) {
      const d = full(t.id, { size: size.id }); d.style = style.id;
      const sides = layout(d, faces, {}), name = `${t.id} ${size.id} ${style.id}`;
      expect(sides, name).toHaveLength(2);
      expect(sides.some((s) => s.qr), name).toBe(true);
      for (const s of sides) for (const x of s.texts) {
        expect(x.x, `${name} ${x.what}`).toBeGreaterThanOrEqual(SAFE - 0.5);
        expect(x.x + x.w, `${name} ${x.what}`).toBeLessThanOrEqual(s.w - SAFE + 0.5);
        expect(x.y + x.h, `${name} ${x.what}`).toBeLessThanOrEqual(s.h - SAFE + 0.5);
        expect(contrast(x.fg, x.bg), `${name} ${x.what}`).toBeGreaterThanOrEqual(3);
      }
      expect(printChecks(d, sides).filter((c) => c.level === 'stop'), name).toEqual([]);
    }
  }, 30_000);
  it('reads a design from outside: known choices, capped words, no control characters', () => {
    expect(readDesign(null)).toBeNull(); expect(readDesign({ v: 2 })).toBeNull();
    const d = readDesign({ ...full('plumbing'), size: 'A0', style: '<svg>', main: 'red', headline: 'x'.repeat(500), points: Array(20).fill('p\u202e\u0000q'), extra: 1 })!;
    expect(d.size).toBe('4x11'); expect(d.style).toBe('band'); expect(d.main).toMatch(/^#/); expect(d.headline).toHaveLength(80); expect(d.points).toHaveLength(5); expect(d.points[0]).toBe('p  q');
    expect('extra' in d).toBe(false);
  });
  it('words a person typed never reach the drawing as markup', () => {
    const svg = toSvg(layout(full('other', { business: '"><script>alert(1)</script>' }), faces, {})[0]!, {}, { title: '"><script>' });
    expect(svg).not.toContain('<script');
  });
  it('picks letters that can be read on any colour', () => {
    for (const c of ['#FFFFFF', '#000000', '#FFD23F', '#125C8C', '#777777']) { expect(contrast(onColour(c), c)).toBeGreaterThanOrEqual(4.4); expect(contrast(readable(c), '#FFFFFF')).toBeGreaterThanOrEqual(4.5); }
  });
  it('the print file has one page a side with the trim and 0.125 in of bleed', async () => {
    const r = readJob({ design: full('roofing'), pictures: { logo: `data:image/png;base64,${DOT}` } });
    if (!r.ok) throw new Error(r.message);
    const { PDFDocument } = await import('pdf-lib'), pdf = await PDFDocument.load(await designPdf(r.job));
    expect(pdf.getPageCount()).toBe(2);
    const p = pdf.getPage(0), trim = p.getTrimBox(), bleed = p.getBleedBox();
    expect([trim.width, trim.height]).toEqual([288, 792]); expect([bleed.width, bleed.height]).toEqual([306, 810]);
    expect(p.getWidth()).toBeGreaterThan(bleed.width);
  });
  it('refuses a picture that is not one, whatever it says it is', () => {
    expect(readJob({ design: full('roofing'), pictures: { photo: `data:image/png;base64,${Buffer.from('<svg onload=alert(1)>').toString('base64')}` } }).ok).toBe(false);
  });
  it('the app gets the same drawing, with its own pictures named', () => {
    const p = designPreview(full('roofing'), { logo: { w: 800, h: 400 } }, 'https://adrunners.ca/q/abc2345')!;
    expect(p.sides).toHaveLength(2); expect(p.sides[0]).toContain('href="pic:logo"');
    expect(designPreview({}, {})).toBeNull();
  });
  it('a request without a counted code (no web address of our own) leads to the web address on the piece', () => {
    const body = { design: full('plumbing', { qr: 'https://old.example.test/q/abc2345' }) };
    const qr = (link?: string) => { const r = readJob(body, link); return r.ok ? r.job.sides.map((s) => s.qr?.text).filter(Boolean)[0] : null; };
    expect(qr('https://ads.example.test/q/abc2345')).toBe('https://ads.example.test/q/abc2345');
    expect(qr('')).toBe('https://rita.example.test');
  });
});
