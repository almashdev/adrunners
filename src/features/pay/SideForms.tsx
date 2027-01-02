'use client'

import { startTransition, useActionState, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { resetBotCheck, Trap, Turnstile } from '@/features/site/forms'
import { buyGift, checkGift, payGift, payInvoice, spendGiftCard, type PayState } from '@/server/actions/pay'

// The forms of an invoice and of a gift card (0204). The next page takes the payment; what was typed stays after a refusal.
const start: PayState = { ok: true, message: '' }
const button = 'inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60 sm:w-auto'
const input = 'mt-1 min-h-[48px] w-full rounded-xl border border-border bg-white px-3 text-base text-black'
const lbl = 'block text-sm font-semibold text-black'

function Form({ action, label, busy, testId, className = 'space-y-4', children }: { action: (s: PayState, f: FormData) => Promise<PayState>; label: string; busy: string; testId: string; className?: string; children?: ReactNode }) {
  const [s, run, pending] = useActionState(action, start)
  const router = useRouter()
  useEffect(() => { if (s.ok && s.go) router.push(s.go); else if (s.message) resetBotCheck() }, [s, router])
  return (
    <form action={run} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => run(data)) }} className={`relative ${className}`} data-testid={testId}>
      {children}
      <button type="submit" disabled={pending} className={button}>{pending ? busy : label}</button>
      {s.message && <p role={s.ok ? 'status' : 'alert'} className={`text-sm font-semibold ${s.ok ? 'text-black' : 'text-red-700'}`}>{s.message}</p>}
    </form>
  )
}

/** Pay an open invoice, or a gift card that waits for its money. */
export const PaySide = ({ kind, token, label }: { kind: 'invoice' | 'gift'; token: string; label: string }) => (
  <Form action={kind === 'invoice' ? payInvoice : payGift} label={label} busy="Opening the payment" testId="pay-side"><input type="hidden" name="token" value={token} /></Form>)

/** On the pay page of a slot. */
export const UseGift = ({ link }: { link: string }) => (
  <Form action={spendGiftCard} label="Use the gift card" busy="One moment" testId="use-gift" className="mt-3 space-y-3"><input type="hidden" name="link" value={link} /><Code id="use-code" /></Form>)
export const CheckGift = () => <Form action={checkGift} label="Show what is left" busy="One moment" testId="check-gift"><Code id="check-code" /></Form>
const Code = ({ id }: { id: string }) => <div><label htmlFor={id} className={lbl}>Gift card code</label><input id={id} name="code" required maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" className={`${input} max-w-sm`} /></div>

/** Buy a card: an amount, who it is from, and who gets it. Left empty, the card goes to the buyer. */
export function BuyGift({ amounts, first, min, max, today, last }: { amounts: number[]; first: number; min: string; max: string; today: string; last: string }) {
  const [pick, setPick] = useState(first ? String(first) : 'other')
  const [other, setOther] = useState(false)
  const [token, setToken] = useState(''), [trap, setTrap] = useState('')
  const box = 'flex min-h-[56px] cursor-pointer items-center justify-center rounded-xl border border-border bg-white px-2 font-display text-lg font-bold text-black transition-colors has-[:checked]:border-brand-dark has-[:checked]:bg-brand-light has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand'
  return (
    <Form action={buyGift} label="Continue to payment" busy="One moment" testId="buy-gift" className="space-y-5">
      <fieldset><legend className={lbl}>Amount</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {amounts.map((a) => <label key={a} className={box}><input type="radio" name="pick" value={a} checked={pick === String(a)} onChange={() => setPick(String(a))} className="sr-only" />${a}</label>)}
          <label className={box}><input type="radio" name="pick" value="other" checked={pick === 'other'} onChange={() => setPick('other')} className="sr-only" />Other</label></div>
        {pick === 'other' ? <div className="mt-3"><label htmlFor="g-amount" className={lbl}>Dollars, from {min} to {max}</label><input id="g-amount" name="amount" inputMode="decimal" required maxLength={12} autoComplete="off" className={`${input} max-w-xs`} /></div> : <input type="hidden" name="amount" value={pick} />}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="g-name" className={lbl}>Your name</label><input id="g-name" name="buyer_name" required maxLength={120} autoComplete="name" className={input} /></div>
        <div><label htmlFor="g-email" className={lbl}>Your email</label><input id="g-email" name="buyer_email" type="email" required maxLength={200} autoComplete="email" className={input} /></div>
      </div>
      <label htmlFor="g-other" className="flex min-h-[44px] items-center gap-3 text-base text-black"><input id="g-other" type="checkbox" checked={other} onChange={(e) => setOther(e.target.checked)} className="h-5 w-5 accent-[var(--brand)]" />Email it to someone else</label>
      {other && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="g-to" className={lbl}>Their name</label><input id="g-to" name="to_name" required maxLength={120} autoComplete="off" className={input} /></div>
          <div><label htmlFor="g-to-email" className={lbl}>Their email</label><input id="g-to-email" name="to_email" type="email" required maxLength={200} autoComplete="off" className={input} /></div>
          <div className="sm:col-span-2"><label htmlFor="g-msg" className={lbl}>A message (optional)</label><textarea id="g-msg" name="message" rows={3} maxLength={500} className={`${input} py-2`} /></div>
          <div><label htmlFor="g-on" className={lbl}>Day to send it (optional)</label><input id="g-on" name="send_on" type="date" min={today} max={last} className={input} /></div>
        </div>)}
      <Trap value={trap} onChange={setTrap} /><input type="hidden" name="cf-turnstile-response" value={token} /><Turnstile onToken={setToken} />
    </Form>
  )
}
