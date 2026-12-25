import type * as PdfJs from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { PageText, Widget } from './model'

// pdf.js in the browser, only on the pages that show a PDF: the files are served from /vendor/pdfjs (scripts/vendor-pdfjs.mjs),
// so no bundle of the site carries them.
export type PdfDoc = PdfJs.PDFDocumentProxy
const AT = '/vendor/pdfjs/'
let lib: Promise<typeof PdfJs> | null = null
export async function openPdf(url: string): Promise<PdfDoc> {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error('The PDF could not be opened. Reload the page.')
  const data = new Uint8Array(await r.arrayBuffer())
  lib ??= (import(/* turbopackIgnore: true */ `${AT}pdf.min.mjs`) as Promise<typeof PdfJs>).then((m) => { m.GlobalWorkerOptions.workerSrc = `${AT}pdf.worker.min.mjs`; return m }).catch((e) => { lib = null; throw e })
  return (await lib).getDocument({ data, isEvalSupported: false }).promise
}
/** Height over width of each page as it is seen. */
export async function pageShapes(doc: PdfDoc): Promise<number[]> {
  const out: number[] = []
  for (let n = 1; n <= doc.numPages; n++) { const v = (await doc.getPage(n)).getViewport({ scale: 1 }); out.push(v.height / v.width) }
  return out
}
export async function drawPage(doc: PdfDoc, n: number, canvas: HTMLCanvasElement, width: number): Promise<void> {
  const page = await doc.getPage(n), v = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
  canvas.width = Math.round(v.width); canvas.height = Math.round(v.height)
  const ctx = canvas.getContext('2d')
  if (ctx) await page.render({ canvasContext: ctx, viewport: v }).promise
}
interface Raw { subtype?: string; fieldType?: string; fieldName?: string; alternativeText?: string; checkBox?: boolean; fieldValue?: unknown; rect?: number[]; readOnly?: boolean; hidden?: boolean }
/** The text and the form fields of every page, for the finder (model.ts findFields). */
export async function readPages(doc: PdfDoc): Promise<PageText[]> {
  const out: PageText[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), v = page.getViewport({ scale: 1 })
    const items = ((await page.getTextContent()).items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>).filter((i) => i.str && i.transform).map((i) => {
      const [x, y] = v.convertToViewportPoint(i.transform![4]!, i.transform![5]!) as [number, number]
      return { str: i.str!, x, y: v.height - y, w: i.width ?? 0, h: Math.abs(i.height ?? 0) || 10 }
    })
    const widgets = ((await page.getAnnotations()) as Raw[]).filter((a) => a.subtype === 'Widget' && a.rect && !a.hidden).map((a): Widget => {
      const [x1, y1, x2, y2] = v.convertToViewportRectangle(a.rect!) as [number, number, number, number], val = a.fieldValue
      return { type: a.fieldType ?? 'Tx', name: a.alternativeText || a.fieldName || '', checkBox: !!a.checkBox, filled: !!a.readOnly || (Array.isArray(val) ? val.some(Boolean) : a.fieldType === 'Btn' ? !!val && val !== 'Off' : !!val),
        x: Math.min(x1, x2) / v.width, y: Math.min(y1, y2) / v.height, w: Math.abs(x2 - x1) / v.width, h: Math.abs(y2 - y1) / v.height }
    })
    out.push({ w: v.width, h: v.height, items, widgets })
  }
  return out
}
