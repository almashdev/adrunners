'use client'

import Link from 'next/link'
import { useActionState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { answerProof, startPayment, type PayState } from '@/server/actions/pay'

const start: PayState = { ok: true, message: '' }
const button = 'inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
const quietButton = 'inline-flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-white px-6 font-semibold text-black hover:border-mid disabled:opacity-60'
const Said = ({ s }: { s: PayState }) => (s.message ? <p role={s.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${s.ok ? 'text-mid' : 'font-semibold text-red-700'}`}>{s.message}</p> : null)

/** Accept the advertising terms and go to the card page. */
export function PayQuote({ token, total, termsVersion }: { token: string; total: string; termsVersion: string }) {
  const [s, run, pending] = useActionState(startPayment, start)
  const router = useRouter()
  useEffect(() => { if (s.ok && s.go) router.push(s.go) }, [s, router])
  return (
    <form action={run} className="mt-4 space-y-3" data-testid="pay-quote">
      <input type="hidden" name="token" value={token} />
      <label className="flex items-start gap-3 text-sm text-black">
        <input type="checkbox" name="terms" required className="mt-1 h-5 w-5 accent-brand-dark" />
        <span>I accept the <Link href="/terms#advertising" className="font-semibold text-brand-dark underline underline-offset-2">advertising terms</Link> (version {termsVersion}), including the cancellation and refund rules.</span>
      </label>
      <button type="submit" disabled={pending} className={button}>{pending ? 'Opening the payment' : `Pay ${total} and book`}</button>
      <Said s={s} />
    </form>
  )
}

/** Approve the proof, or say what to change. */
export function ProofAnswer({ token }: { token: string }) {
  const [s, run, pending] = useActionState(answerProof, start)
  if (s.ok && s.message) return <p role="status" className="mt-3 text-sm font-semibold text-emerald-800">{s.message}</p>
  return (
    <div className="mt-4 space-y-4" data-testid="proof-answer">
      <form action={run}><input type="hidden" name="token" value={token} /><input type="hidden" name="answer" value="approve" />
        <button type="submit" disabled={pending} className={button}>Approve the proof</button></form>
      <form action={run} className="space-y-2"><input type="hidden" name="token" value={token} /><input type="hidden" name="answer" value="change" />
        <label htmlFor="proof-note" className="block text-sm font-semibold text-black">What should we change?</label>
        <textarea id="proof-note" name="note" rows={3} maxLength={1000} className="w-full rounded-xl border border-border bg-white p-3 text-sm text-black" />
        <button type="submit" disabled={pending} className={quietButton}>Ask for changes</button></form>
      <Said s={s} />
    </div>
  )
}
