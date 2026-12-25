'use client'

import { useEffect, useState } from 'react'
import { sbtn2, sinput } from '@/features/staff/styles'
import { PARTY_WORD, type PartyKind } from './model'

export interface Signer { party_kind: PartyKind; party_id: string; signer_name: string; signer_email: string }
interface Person { kind: PartyKind; id: string; name: string; email: string | null; business: string | null }
const lbl = 'mb-1 block text-xs font-semibold text-mid'

/** Who signs: find someone we know, or type a name and an email. The fields are named, so a form can send them. */
export function WhoSigns({ value, onChange, find }: { value: Signer; onChange: (s: Signer) => void; find: string }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ q: string; people: Person[] } | null>(null)
  const words = q.trim()
  useEffect(() => {
    if (words.length < 2) return
    const stop = new AbortController()
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/staff/sign-doc/people?q=${encodeURIComponent(words)}`, { cache: 'no-store', signal: stop.signal })
        if (r.ok) setFound({ q: words, people: ((await r.json()) as { people: Person[] }).people })
      } catch { /* a newer search replaced this one, or the network is away: a name and email can be typed */ }
    }, 200)
    return () => { clearTimeout(t); stop.abort() }
  }, [words])
  const known = value.party_kind !== 'other'
  const list = words.length >= 2 && found?.q === words ? found.people : null
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-bold text-black">Who signs</legend>
      <input type="hidden" name="party_kind" value={value.party_kind} /><input type="hidden" name="party_id" value={value.party_id} />
      {known ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-black" data-testid="picked-signer"><span>{PARTY_WORD[value.party_kind]} on file</span>
          <button type="button" className={`${sbtn2} min-h-[44px]`} onClick={() => onChange({ ...value, party_kind: 'other', party_id: '' })}>Someone else</button></p>
      ) : (
        <div><label className={lbl} htmlFor="who-find">Find {find}</label>
          <input id="who-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, business or email" autoComplete="off" maxLength={60} className={`${sinput} min-h-[44px]`} />
          {list && (list.length ? (
            <ul className="mt-1 divide-y divide-border overflow-hidden rounded-lg border border-border bg-white" data-testid="people">
              {list.map((p) => (<li key={p.id}><button type="button" className="flex min-h-[44px] w-full flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-left text-sm text-black hover:bg-brand-light"
                onClick={() => { onChange({ party_kind: p.kind, party_id: p.id, signer_name: p.name, signer_email: p.email ?? '' }); setQ('') }}><span className="min-w-0 break-words font-semibold">{p.name}{p.business && p.business !== p.name ? `, ${p.business}` : ''}</span><span className="text-xs text-mid">{PARTY_WORD[p.kind]}</span></button></li>))}
            </ul>) : <p role="status" className="mt-1 text-sm text-mid">Nobody found. Type their name and email below.</p>)}
        </div>)}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-3">
        <div><label className={lbl} htmlFor="who-name">Their full name</label><input id="who-name" name="signer_name" required minLength={2} maxLength={120} autoComplete="off" value={value.signer_name} onChange={(e) => onChange({ ...value, signer_name: e.target.value })} className={`${sinput} min-h-[44px]`} /></div>
        <div><label className={lbl} htmlFor="who-email">Their email</label><input id="who-email" name="signer_email" type="email" required maxLength={200} autoComplete="off" value={value.signer_email} onChange={(e) => onChange({ ...value, signer_email: e.target.value })} className={`${sinput} min-h-[44px]`} /></div>
      </div>
    </fieldset>
  )
}
