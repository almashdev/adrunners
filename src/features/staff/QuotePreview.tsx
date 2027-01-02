'use client'

import { useRef, useState, useTransition } from 'react'
import { previewQuote, type PreviewState } from '@/server/actions/staff'
import { sbtn2 } from './styles'

/** Inside the quote form: shows the email as it would go out with what is typed now. Nothing is sent. */
export function QuotePreview() {
  const ref = useRef<HTMLDivElement>(null)
  const [s, set] = useState<PreviewState | null>(null)
  const [busy, go] = useTransition()
  const show = () => { const f = ref.current?.closest('form'); if (f) { const data = new FormData(f); go(async () => set(await previewQuote(data))) } }
  return (
    <div ref={ref} className="space-y-2">
      <button type="button" onClick={show} disabled={busy} data-guide="booking-quote-preview" className={sbtn2}>{busy ? 'One moment' : 'See the email first'}</button>
      {s && (s.ok ? (
        <div role="status" data-testid="quote-preview" className="rounded-xl border border-border bg-white p-3 text-sm text-black">
          <p className="text-xs text-mid">Nothing is sent yet. Changed the price or the note? Press the button again.</p>
          <p className="mt-2"><b>To:</b> <span className="break-all">{s.to}</span></p><p><b>Subject:</b> {s.subject}</p>
          <p className="mt-2 whitespace-pre-wrap break-words border-t border-border pt-2">{s.text}</p>
        </div>) : <p role="alert" className="text-sm font-semibold text-red-700">{s.message}</p>)}
    </div>
  )
}

/** What the quote still needs, before it goes. Each line says where to put it right. */
export const QuoteMissing = ({ list }: { list: readonly string[] }) => (
  <div data-testid="quote-missing" className={`mb-3 rounded-xl border p-3 text-sm text-black ${list.length ? 'border-amber-300 bg-amber-50' : 'border-border bg-white'}`}>
    {list.length ? <><p className="font-semibold">Before you send it</p><ul className="mt-1 list-disc space-y-1 pl-5">{list.map((x) => <li key={x}>{x}</li>)}</ul></> : <p>Everything the quote needs is here.</p>}
  </div>
)
