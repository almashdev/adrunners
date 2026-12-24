import 'server-only'
import { SITE_DOMAIN } from '@/lib/domain'

// The one-page flyer for a referral partner's counter (ported from carmacars web/src/features/referral/flyer.ts, 0164): who sent
// you, the QR code of the partner's link and the short address. Plain Latin text only (the standard PDF fonts).
export interface FlyerInput { business: string; code: string; link: string }

const ascii = (s: string) => s.normalize('NFKD').replace(/[^\x20-\x7E]/g, '')

/** The QR code of a link as rows of dark and light squares. */
export async function qrMatrix(text: string): Promise<boolean[][]> {
  const qrcode = (await import('qrcode-generator')).default
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)))
}

export async function flyerPdf(i: FlyerInput): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  pdf.setTitle(`AdRunners flyer for ${ascii(i.business)}`)
  pdf.setAuthor('AdRunners')
  const page = pdf.addPage([612, 792])
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const reg = await pdf.embedFont(StandardFonts.Helvetica)
  const ink = rgb(0.07, 0.07, 0.07), grey = rgb(0.38, 0.4, 0.44), brand = rgb(0x2b / 255, 0x92 / 255, 0xd9 / 255)
  const W = 612
  const centre = (t: string, y: number, size: number, f = reg, c = ink) => page.drawText(t, { x: (W - f.widthOfTextAtSize(t, size)) / 2, y, size, font: f, color: c })
  const wrap = (t: string, size: number, max: number) => {
    const out: string[] = []; let line = ''
    for (const w of t.split(/\s+/)) { const next = line ? `${line} ${w}` : w; if (reg.widthOfTextAtSize(next, size) > max && line) { out.push(line); line = w } else line = next }
    if (line) out.push(line)
    return out
  }
  // the brand band: "Ad" in white and "Runners" in the logo blue, as on the site header
  page.drawRectangle({ x: 0, y: 700, width: W, height: 92, color: ink })
  const a = 'Ad', b = 'Runners', size = 34, wA = bold.widthOfTextAtSize(a, size), wB = bold.widthOfTextAtSize(b, size), x = (W - wA - wB) / 2
  page.drawText(a, { x, y: 745, size, font: bold, color: rgb(1, 1, 1) })
  page.drawText(b, { x: x + wA, y: 745, size, font: bold, color: brand })
  centre('Door hanger printing and delivery in the GTA', 716, 13, reg, rgb(0.85, 0.87, 0.9))
  centre('Want more local customers?', 650, 27, bold)
  wrap(`${ascii(i.business)} sent you. Scan the code, pick your area and send a slot request. A person confirms the area, the slot and the price with you before you pay.`, 15, 440)
    .forEach((l, k) => centre(l, 618 - k * 21, 15, reg, grey))
  const m = await qrMatrix(i.link)
  const side = 270, cell = side / (m.length + 8), x0 = (W - side) / 2, y0 = 250
  page.drawRectangle({ x: x0 - 6, y: y0 - 6, width: side + 12, height: side + 12, color: rgb(1, 1, 1), borderColor: ink, borderWidth: 2 })
  m.forEach((row, r) => row.forEach((dark, c) => { if (dark) page.drawRectangle({ x: x0 + (c + 4) * cell, y: y0 + side - (r + 5) * cell, width: cell + 0.2, height: cell + 0.2, color: ink }) }))
  centre(ascii(i.link.replace(/^https?:\/\//, '')), 214, 20, bold)
  centre(`Tell us the code ${i.code} if you ask for a quote another way.`, 188, 13, reg, grey)
  ;['Printed door hangers and flyers, delivered by hand', 'Pick the neighbourhoods and the number of doors', 'Proof of delivery photos for every run']
    .forEach((f, k) => centre(`- ${f}`, 140 - k * 20, 13, reg, ink))
  centre(SITE_DOMAIN, 40, 12, reg, grey)
  return pdf.save()
}
