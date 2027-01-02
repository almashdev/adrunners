'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { UploadStatus, useUpload } from '@/features/uploads/useUpload'
import { DOCUMENT_COPY as C, type DocKind } from './copy'

const input = 'mt-1 min-h-11 w-full rounded-lg border border-border bg-white px-3 py-2 text-base text-black'

/** A distributor sends one document from their private page. The server checks the link, the kind, the date and the bytes. */
export function DocumentSend({ token, kinds, button }: { token: string; kinds: DocKind[]; button: string }) {
  const router = useRouter(), up = useUpload(), form = useRef<HTMLFormElement>(null)
  const [id, setId] = useState(kinds[0]!.id), kind = kinds.find((k) => k.id === id) ?? kinds[0]!
  function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget), file = f.get('file')
    if (!(file instanceof File) || !file.size) return up.refuse('Pick the file of your document.')
    const body = new FormData()
    body.set('file', file)
    const q = new URLSearchParams({ kind: kind.id, ...(kind.needs_end ? { ends_on: String(f.get('ends_on') ?? '') } : {}) })
    void up.send(`/my-statement/${token}/document?${q}`, body, 'distributor document', (a) => { if (a.ok) { form.current?.reset(); router.refresh() } })
  }
  return (
    <form ref={form} onSubmit={send} className="mt-4 grid max-w-xl gap-3 sm:grid-cols-2" data-testid="document-form">
      <label className="text-sm font-semibold text-black">{C.kind}<select name="kind" value={kind.id} onChange={(e) => setId(e.target.value)} className={input}>{kinds.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
      {kind.needs_end && <label className="text-sm font-semibold text-black">{C.ends}<input key={kind.id} name="ends_on" type="date" required className={input} /></label>}
      {kind.hint && <p className="text-sm text-mid sm:col-span-2">{kind.hint}</p>}
      <label className="text-sm font-semibold text-black sm:col-span-2">{C.file}<input name="file" type="file" required accept="application/pdf,image/png,image/jpeg" className="mt-1 block w-full text-base text-black file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-border file:bg-white file:px-3 file:text-base file:font-semibold" /></label>
      <div className="sm:col-span-2"><button type="submit" disabled={up.busy} className={button}>{C.send}</button>
        <UploadStatus upload={up} word="Sending" />
        {up.answer?.ok && <p role="status" className="mt-2 font-semibold text-black">{C.sent}</p>}</div>
    </form>
  )
}
