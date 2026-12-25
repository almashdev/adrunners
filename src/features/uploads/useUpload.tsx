'use client'

import { useRef, useState } from 'react'
import { sendUpload, type UploadAnswer } from './send-file'

interface State { busy: boolean; pct: number; answer: UploadAnswer | null }
const idle: State = { busy: false, pct: 0, answer: null }

/** One upload at a time: progress, the answer, and the last send kept so Try again needs no second pick. */
export function useUpload() {
  const [s, setS] = useState<State>(idle)
  const last = useRef<(() => Promise<UploadAnswer>) | null>(null)
  function send(url: string, body: FormData, what: string, done?: (a: UploadAnswer) => void) {
    last.current = async () => {
      setS({ ...idle, busy: true })
      const a = await sendUpload(url, body, what, (pct) => setS((x) => (x.busy ? { ...x, pct } : x)))
      setS({ busy: false, pct: 0, answer: a })
      done?.(a)
      return a
    }
    return last.current()
  }
  /** A refusal made in the browser (type or size), shown like the server's. */
  const refuse = (message: string) => { last.current = null; setS({ ...idle, answer: { ok: false, message, again: false, retried: false } }) }
  return { ...s, send, refuse, retry: () => void last.current?.() }
}

/** How much is sent, or why it did not arrive with a Try again button. */
export function UploadStatus({ upload, word = 'Uploading' }: { upload: ReturnType<typeof useUpload>; word?: string }) {
  const { busy, pct, answer, retry } = upload
  if (busy) return <p role="status" className="mt-2 text-sm text-mid">{word}{pct ? ` ${pct}%` : ''}{pct ? <progress max={100} value={pct} aria-label={word} className="mt-1 block h-2 w-full accent-brand-dark" /> : null}</p>
  if (!answer || answer.ok || !answer.message) return null
  return (
    <div className="mt-2">
      <p role="alert" className="text-sm font-semibold text-red-700">{answer.message}</p>
      {answer.again && <button type="button" onClick={retry} className="mt-2 min-h-[44px] rounded-lg border border-border bg-white px-4 text-sm font-semibold text-black">Try again</button>}
    </div>
  )
}
