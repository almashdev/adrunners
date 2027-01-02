'use client'

import { useState } from 'react'
import { amountText } from '@almash/kit/native-app/typing'
import { centsInput, dollarsCents } from '@/lib/money'
import { Act } from './Act'
import { sbtn2, sinput } from './styles'

// Writing an invoice to anyone (0196): lines with a running total. The database adds it up again and decides the HST.
export interface Person { name: string; email: string; kind: string }
export interface Draft { id: string; bill_to: string; contact_name: string | null; email: string | null; address: string | null; note: string | null; due_on: string | null; lines: Array<{ label: string; quantity: number; unit_cents: number }> }
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'
const empty = { label: '', quantity: '1', unit: '' }

export function InvoiceForm({ people, rate, due, draft }: { people: Person[]; rate: number; due: string; draft?: Draft }) {
  const [lines, setLines] = useState(() => draft?.lines.length ? draft.lines.map((l) => ({ label: l.label, quantity: String(l.quantity), unit: centsInput(l.unit_cents) })) : [empty])
  const [email, setEmail] = useState(draft?.email ?? ''), [name, setName] = useState(draft?.bill_to ?? '')
  const set = (n: number, k: keyof typeof empty, v: string) => setLines((a) => a.map((l, i) => (i === n ? { ...l, [k]: v } : l)))
  const num = (v: string) => { const t = Number(amountText(v)); return Number.isFinite(t) ? t : 0 }
  const sub = lines.reduce((t, l) => t + Math.round(num(l.quantity) * num(l.unit) * 100), 0), tax = Math.round((sub * rate) / 10000)
  const pick = (v: string) => { const p = people.find((x) => x.email === v); if (p) { setEmail(p.email); setName(p.name) } }
  return (
    <Act action="invoice_save" hidden={{ ...(draft ? { id: draft.id } : {}), lines: JSON.stringify(lines) }} label={draft ? 'Save the invoice' : 'Make the invoice'} className="space-y-4" guide="invoice-save">
      {people.length > 0 && <div><label className={lbl} htmlFor="iv_pick">Someone we know (optional)</label><select id="iv_pick" className={sinput} value={people.some((p) => p.email === email) ? email : ''} onChange={(e) => pick(e.target.value)}><option value="">Anyone else</option>{people.map((p) => <option key={p.kind + p.email} value={p.email}>{p.name} ({p.kind.toLowerCase()})</option>)}</select></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={lbl} htmlFor="iv_to">Person or company</label><input id="iv_to" name="bill_to" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={sinput} /></div>
        <div><label className={lbl} htmlFor="iv_email">Email</label><input id="iv_email" name="email" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} className={sinput} /></div>
        <div><label className={lbl} htmlFor="iv_contact">Contact (optional)</label><input id="iv_contact" name="contact_name" maxLength={120} defaultValue={draft?.contact_name ?? ''} className={sinput} /></div>
        <div><label className={lbl} htmlFor="iv_due">Due day</label><input id="iv_due" name="due_on" type="date" required defaultValue={draft?.due_on ?? due} className={sinput} /></div>
        <div className="sm:col-span-2"><label className={lbl} htmlFor="iv_address">Address (optional)</label><input id="iv_address" name="address" maxLength={300} defaultValue={draft?.address ?? ''} className={sinput} /></div>
      </div>
      <fieldset className="space-y-3"><legend className={lbl}>Lines, before HST</legend>
        {lines.map((l, n) => (
          <div key={n} className="grid grid-cols-2 items-end gap-2 border-b border-border pb-3 sm:grid-cols-[minmax(0,1fr)_90px_130px_auto] sm:border-0 sm:pb-0" data-testid="invoice-line">
            <div className="col-span-2 sm:col-span-1"><label className={lbl} htmlFor={`iv_l${n}`}>What for</label><input id={`iv_l${n}`} required maxLength={200} value={l.label} onChange={(e) => set(n, 'label', e.target.value)} className={sinput} /></div>
            <div><label className={lbl} htmlFor={`iv_q${n}`}>How many</label><input id={`iv_q${n}`} required inputMode="decimal" maxLength={12} value={l.quantity} onChange={(e) => set(n, 'quantity', e.target.value)} className={sinput} /></div>
            <div><label className={lbl} htmlFor={`iv_u${n}`}>Price of one, $</label><input id={`iv_u${n}`} required inputMode="decimal" maxLength={12} value={l.unit} onChange={(e) => set(n, 'unit', e.target.value)} className={sinput} /></div>
            {lines.length > 1 && <button type="button" onClick={() => setLines((a) => a.filter((_, i) => i !== n))} className={`${sbtn2} col-span-2 sm:col-span-1`} aria-label={`Take off line ${n + 1}`}>Take off</button>}
          </div>))}
        {lines.length < 30 && <button type="button" onClick={() => setLines((a) => [...a, empty])} className={sbtn2}>Add a line</button>}
      </fieldset>
      <p className="text-sm text-black" data-testid="invoice-total" aria-live="polite">{dollarsCents(sub)} and {dollarsCents(tax)} HST: <b>{dollarsCents(sub + tax)}</b></p>
      <div><label className={lbl} htmlFor="iv_note">Note on the invoice (optional)</label><textarea id="iv_note" name="note" rows={2} maxLength={1000} defaultValue={draft?.note ?? ''} className={`${sinput} py-2`} /></div>
      <label htmlFor="iv_send" className="flex min-h-[44px] items-center gap-2 text-sm text-black"><input id="iv_send" type="checkbox" name="send" defaultChecked className="h-5 w-5" />Email it now. Once it is sent it stays as it is.</label>
    </Act>
  )
}
