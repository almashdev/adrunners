'use client'

import { useId, useState } from 'react'
import { answerMany } from '@/server/actions/staff'
import { sbtn, sbtn2, sinput } from '@/features/staff/styles'
import { Said } from '@almash/kit/ui/said'
import { batchText, type BatchRow } from './model'

/** One answer to several people who wait (0204). First who gets what, word for word, then the button that sends it. */
export function BatchAnswer({ rows }: { rows: BatchRow[] }) {
  const id = useId()
  const [subject, setSubject] = useState('Your message to AdRunners'), [body, setBody] = useState('')
  const [shown, setShown] = useState(false), [off, setOff] = useState<string[]>([]), [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null)
  const may = rows.filter((r) => !r.skip), out = rows.filter((r) => r.skip), to = may.filter((r) => !off.includes(r.key)).slice(0, 50)
  const mail = to.some((r) => r.channel === 'email'), long = to.filter((r) => r.channel === 'text' && batchText(body.trim(), r.first).length > 500).length
  const missing = [body.trim().length < 2 && 'a message', mail && !subject.trim() && 'a subject'].filter(Boolean).join(' and ')
  const send = async () => {
    setBusy(true)
    const r = await answerMany({ subject, body, keys: to.map((x) => x.key) }).catch(() => ({ ok: false, message: 'That did not go through. Look at who still waits, then try again.' }))
    setSaid(r); setBusy(false)
    if (r.ok) { setBody(''); setShown(false); setOff([]) }
  }
  return (
    <div data-testid="batch-answer" className="space-y-3 text-sm">
      <p className="text-mid">{`${may.length} of ${rows.length} can get it. Write {name} where the first name goes. Each message is signed with your first name, and leads go out as an email, texts and missed calls as a text.`}</p>
      <div><label htmlFor={`${id}s`} className="mb-1 block font-semibold text-black">Subject (emails only)</label><input id={`${id}s`} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} className={sinput} /></div>
      <div><label htmlFor={`${id}b`} className="mb-1 block font-semibold text-black">Message</label><textarea id={`${id}b`} value={body} rows={5} maxLength={2000} placeholder={'Hi {name}, thanks for your message.'} onChange={(e) => setBody(e.target.value)} className={`${sinput} py-2`} /></div>
      {!shown ? <div className="flex flex-wrap items-center gap-3"><button type="button" className={sbtn2} disabled={!!missing} onClick={() => { setShown(true); setSaid(null) }}>Show who gets what</button>{missing && <span className="text-mid">Write {missing} first.</span>}</div> : <>
        <h3 className="font-semibold text-black">Who gets what</h3>
        <ul className="space-y-2" aria-label="Who gets what">{may.map((r) => { const on = to.includes(r); return (
          <li key={r.key} data-testid="batch-to" className="rounded-lg border border-border p-3">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 shrink-0" checked={on} onChange={() => setOff(on ? [...off, r.key] : off.filter((k) => k !== r.key))} />
              <span className="min-w-0"><span className="block font-semibold text-black">{r.name}</span><span className="block break-words text-mid">{r.channel === 'email' ? 'Email' : 'Text'} to {r.to}</span></span></label>
            {on && <p className="mt-2 whitespace-pre-wrap break-words border-t border-border pt-2 text-black">{r.channel === 'email' && <strong className="block">{batchText(subject.trim(), r.first)}</strong>}{batchText(body.trim(), r.first)}</p>}
          </li>) })}</ul>
        {out.length > 0 && <details><summary className="min-h-[44px] cursor-pointer py-2.5 font-semibold text-brand-dark">{`Left out (${out.length})`}</summary><ul className="space-y-1">{out.map((r) => <li key={r.key} data-testid="batch-out" className="break-words text-black">{r.name}: <span className="text-mid">{r.skip}</span></li>)}</ul></details>}
        {may.length > 50 && <p className="text-mid">50 people at most in one go. Send, then do the rest.</p>}
        {long > 0 && <p role="alert" className="font-semibold text-red-700">A text is 500 characters at most. Write less, or untick the people who get a text.</p>}
        <div className="flex flex-wrap items-center gap-3"><button type="button" className={sbtn} disabled={busy || !to.length || !!missing || long > 0} onClick={send}>{busy ? 'Sending' : `Send to ${to.length} ${to.length === 1 ? 'person' : 'people'}`}</button><button type="button" className={sbtn2} disabled={busy} onClick={() => setShown(false)}>Back</button>{missing ? <span className="text-mid">Write {missing} first.</span> : !to.length && <span className="text-mid">Tick at least one person.</span>}</div>
      </>}
      {said && (said.ok ? <Said text={said.message} at={said} className="text-sm text-mid" /> : <p role="alert" className="font-semibold text-red-700">{said.message}</p>)}
    </div>
  )
}
