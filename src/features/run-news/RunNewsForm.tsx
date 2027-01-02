'use client'

import { useState } from 'react'
import { resetBotCheck, SentNotice, Trap, Turnstile } from '@/features/site/forms'
import { btn } from '@/features/site/Parts'

const input = 'min-h-[48px] w-full rounded-xl border border-border bg-white px-3.5 text-base text-black focus:border-brand-dark focus:outline-none focus:ring-2 focus:ring-brand/20'
const box = 'flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-border bg-white px-4 text-base text-black has-[:checked]:border-brand-dark'

/** Which areas to hear about. Without `link` it asks for the address; with it, it confirms, changes or stops. */
export function RunNewsForm({ areas, start, email = '', link }: { areas: Array<{ slug: string; name: string }>; start: { areas: string[]; new_areas: boolean }; email?: string; link?: { key: string; state: 'asked' | 'on' | 'off'; on: boolean } }) {
  const [picked, setPicked] = useState(start.areas), [fresh, setFresh] = useState(start.new_areas), [mail, setMail] = useState(email), [trap, setTrap] = useState(''), [bot, setBot] = useState('')
  const [s, setS] = useState<{ busy?: boolean; ok?: boolean; message?: string }>({})
  async function send(what: 'save' | 'stop') {
    const need = what === 'stop' ? '' : !picked.length && !fresh ? 'Pick an area, or new areas.' : !link && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(mail.trim()) ? 'Add a valid email address.' : ''
    if (need) { setS({ message: need }); return }
    setS({ busy: true })
    const r = (await fetch('/api/run-news', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ areas: picked, new_areas: fresh, ...(link ? { key: link.key, what } : { email: mail, website: trap, turnstile: bot }) }) }).then((x) => x.json()).catch(() => null)) as { ok?: boolean; message?: string } | null
    setS({ ok: !!r?.ok, message: r?.message ?? 'We could not reach the site. Check your connection and try again.' })
    if (!link) resetBotCheck()
  }
  if (s.ok) return <SentNotice data-testid="run-news-done"><p className="text-base font-semibold text-black">{s.message}</p></SentNotice>
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void send('save') }} data-testid="run-news-form">
      <fieldset><legend className="font-semibold text-black">Tell me about</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {areas.map((a) => <label key={a.slug} className={box}><input type="checkbox" className="size-5 accent-brand-dark" checked={picked.includes(a.slug)} onChange={(e) => setPicked((l) => (e.target.checked ? [...l, a.slug] : l.filter((x) => x !== a.slug)))} />{a.name}</label>)}
          <label className={box}><input type="checkbox" className="size-5 accent-brand-dark" checked={fresh} onChange={(e) => setFresh(e.target.checked)} />New areas</label>
        </div></fieldset>
      {!link && <div className="mt-4"><label htmlFor="rn_email" className="text-sm font-semibold text-black">Email</label><input id="rn_email" type="email" autoComplete="email" maxLength={254} className={`${input} mt-1`} value={mail} onChange={(e) => setMail(e.target.value)} />
        <p className="mt-2 text-sm text-mid">We send you a link to confirm. After that you get one email when new dates open, at most one a day. Every email has a link that stops them.</p><Trap value={trap} onChange={setTrap} /><Turnstile onToken={setBot} /></div>}
      {s.message && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{s.message}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-4"><button type="submit" disabled={s.busy} className={btn}>{s.busy ? 'One moment' : !link ? 'Email me new dates' : link.state === 'asked' ? 'Confirm' : link.state === 'off' ? 'Start these emails' : 'Save'}</button>
        {link && link.on && <button type="button" disabled={s.busy} onClick={() => void send('stop')} className="inline-flex min-h-[44px] items-center font-semibold text-black underline underline-offset-4">Stop these emails</button>}</div>
    </form>
  )
}
