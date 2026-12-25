'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { drawPage, openPdf, pageShapes, type PdfDoc } from './pdf-view'

/** The pages of a PDF, one under the other, each drawn when it comes near the screen. `over` puts boxes on a page: its box has
 *  the size of the page, so a place in parts of the page is a plain percentage. */
export function PdfPages({ url, over, onReady }: { url: string; over: (page: number) => ReactNode; onReady?: (doc: PdfDoc) => void }) {
  const [doc, setDoc] = useState<{ pdf: PdfDoc; shapes: number[] } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const ready = useRef(onReady)
  useEffect(() => { ready.current = onReady })
  useEffect(() => {
    let off = false
    openPdf(url).then(async (pdf) => { const shapes = await pageShapes(pdf); if (!off) { setDoc({ pdf, shapes }); ready.current?.(pdf) } }).catch(() => { if (!off) setFailed('The PDF could not be shown. Reload the page, or download it.') })
    return () => { off = true }
  }, [url])
  if (failed) return <p role="alert" className="rounded-xl border border-border bg-white p-5 text-sm font-semibold text-red-700">{failed} <a href={url} className="text-brand-dark underline underline-offset-2">Download the PDF</a></p>
  if (!doc) return <p role="status" className="rounded-xl border border-border bg-white p-5 text-sm text-mid">Opening the PDF</p>
  return (
    <ol className="space-y-4" data-testid="pdf-pages">
      {doc.shapes.map((shape, i) => (
        <li key={i}><p className="mb-1 text-xs font-semibold text-mid">Page {i + 1} of {doc.shapes.length}</p>
          <div data-page={i + 1} className="relative w-full overflow-hidden rounded-lg border border-border bg-white" style={{ aspectRatio: `1 / ${shape}`, containerType: 'size' }}>
            <PageCanvas pdf={doc.pdf} n={i + 1} />{over(i + 1)}
          </div></li>))}
    </ol>
  )
}
function PageCanvas({ pdf, n }: { pdf: PdfDoc; n: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const see = new IntersectionObserver((list) => {
      if (!list.some((e) => e.isIntersecting)) return
      see.disconnect()
      void drawPage(pdf, n, el, Math.min(1800, Math.max(900, el.clientWidth * (window.devicePixelRatio || 1)))).catch(() => setBad(true))
    }, { rootMargin: '600px' })
    see.observe(el)
    return () => see.disconnect()
  }, [pdf, n])
  return <><canvas ref={ref} role="img" aria-label={`Page ${n} of the document`} className="absolute inset-0 size-full" />
    {bad && <p role="alert" className="absolute inset-x-4 top-4 rounded-lg border border-border bg-white p-3 text-sm font-semibold text-red-700">Page {n} could not be shown. Download the PDF and read it there before you sign.</p>}</>
}
