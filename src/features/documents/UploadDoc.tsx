'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { sbtn, sinput } from '@/features/staff/styles'
import { MAX_MB } from './model'
import { post } from './post'
import { WhoSigns, type Signer } from './WhoSigns'

/** A new document to sign: the PDF, its title and who signs. The next page finds the places in it. */
export function UploadDoc({ find }: { find: string }) {
  const router = useRouter()
  const [who, setWho] = useState<Signer>({ party_kind: 'other', party_id: '', signer_name: '', signer_email: '' })
  const [title, setTitle] = useState('')
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false })
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const body = new FormData(e.currentTarget), file = body.get('file')
    if (file instanceof File && file.size > MAX_MB * 1024 * 1024) return setState({ busy: false, error: `The file is larger than ${MAX_MB} MB.` })
    setState({ busy: true })
    const r = await post<{ id: string }>('/api/staff/sign-doc', body)
    if (r.ok) router.push(`/staff/documents/${r.id}`)
    else setState({ busy: false, error: r.message })
  }
  return (
    <form onSubmit={(e) => void send(e)} className="space-y-4" data-testid="doc-upload">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="mb-1 block text-xs font-semibold text-mid" htmlFor="doc-file">PDF, up to {MAX_MB} MB</label>
          <input id="doc-file" name="file" type="file" required accept=".pdf,application/pdf" onChange={(e) => { const n = e.target.files?.[0]?.name; if (n && !title) setTitle(n.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').slice(0, 100)) }}
            className="block w-full text-base text-black file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-brand-dark file:px-4 file:text-sm file:font-semibold file:text-white" /></div>
        <div><label className="mb-1 block text-xs font-semibold text-mid" htmlFor="doc-title">Title, as the signer sees it</label><input id="doc-title" name="title" required minLength={2} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} className={`${sinput} min-h-[44px]`} /></div>
      </div>
      <WhoSigns value={who} onChange={setWho} find={find} />
      <button type="submit" disabled={state.busy} title={state.busy ? 'One moment: this is still working.' : undefined} className={`${sbtn} min-h-[44px]`}>{state.busy ? 'Uploading' : 'Upload and find the places'}</button>
      {state.error && <p role="alert" className="text-sm font-semibold text-red-700">{state.error}</p>}
    </form>
  )
}
