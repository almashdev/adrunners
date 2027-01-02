'use client'

import Link from 'next/link'
import { useActionState, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { answerOffer, answerProof, answerQuestion, applyPromo, askChange, payBalance, reportProblem, startPayment, type PayState } from '@/server/actions/pay'
import { PROBLEM_KINDS, PROBLEMS, type ProblemKind } from './problem-words'

const start: PayState = { ok: true, message: '' }
const button = 'inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
const quietButton = 'inline-flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-white px-6 font-semibold text-black hover:border-mid disabled:opacity-60'
const Said = ({ s }: { s: PayState }) => (s.message ? <p role={s.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${s.ok ? 'text-mid' : 'font-semibold text-red-700'}`}>{s.message}</p> : null)

/** Sign the advertising terms (typed name and consent) and pay: by card on the next page, or with the saved card. */
export function PayQuote({ token, total, termsVersion, terms, savedCard }: { token: string; total: string; termsVersion: string; terms: ReactNode; savedCard: string | null }) {
  const [s, run, pending] = useActionState(startPayment, start)
  const router = useRouter()
  useEffect(() => { if (s.ok && s.go) router.push(s.go) }, [s, router])
  if (s.ok && s.message) return <p role="status" data-testid="paid-saved" className="mt-4 text-sm font-semibold text-emerald-800">{s.message}</p>
  return (
    <form action={run} className="mt-4 space-y-3" data-testid="pay-quote">
      <input type="hidden" name="token" value={token} />
      <details className="rounded-xl border border-border bg-white p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-black">Read the advertising terms you sign (version {termsVersion})</summary>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-2 text-black">{terms}</div>
      </details>
      <div>
        <label htmlFor="signer" className="block text-sm font-semibold text-black">Your full name, as your signature</label>
        <input id="signer" name="signer" required minLength={2} maxLength={120} autoComplete="name" className="mt-1 min-h-[48px] w-full rounded-xl border border-border bg-white px-3 text-black" />
      </div>
      <label className="flex items-start gap-3 text-base text-black">
        <input type="checkbox" name="consent" required className="mt-1 h-5 w-5 accent-brand-dark" />
        <span>I sign the <Link href="/terms#advertising" className="font-semibold text-brand-dark underline underline-offset-2">advertising terms</Link> electronically, including the cancellation and refund rules, and my typed name has the same effect as a signature on paper.</span>
      </label>
      {!savedCard && <label className="flex items-start gap-3 text-base text-black"><input type="checkbox" name="keep_card" className="mt-1 h-5 w-5 accent-brand-dark" /><span>Keep my card for my next campaign (you can remove it from your account at any time).</span></label>}
      <div className="flex flex-wrap gap-3">
        {savedCard && <button type="submit" name="saved" value="1" disabled={pending} className={button}>{pending ? 'Paying' : `Sign and pay ${total} with ${savedCard}`}</button>}
        <button type="submit" disabled={pending} className={savedCard ? quietButton : button}>{pending ? 'Opening the payment' : savedCard ? 'Pay with another card' : `Pay ${total} and book`}</button>
      </div>
      <Said s={s} />
    </form>
  )
}

/** The Pay button of one open amount on a booked slot: the server works the amount out again, then opens the pay page. */
export function PayBalance({ token, label, name }: { token: string; label: string; name: string }) {
  const [s, run, pending] = useActionState(payBalance, start)
  const router = useRouter()
  useEffect(() => { if (s.ok && s.go) router.push(s.go) }, [s, router])
  return (
    <form action={run} className="w-full sm:w-auto"><input type="hidden" name="token" value={token} />
      <button type="submit" disabled={pending} aria-label={name} className={`${button} w-full sm:w-auto`}>{pending ? 'Opening the payment' : label}</button><Said s={s} /></form>
  )
}

/** One tap for a new price when the old quote can no longer be paid. */
export function AskFreshQuote({ token }: { token: string }) {
  const [s, run, pending] = useActionState(askChange, start)
  return (
    <form action={run} className="mt-3" data-testid="fresh-quote"><input type="hidden" name="token" value={token} /><input type="hidden" name="kind" value="new_quote" />
      <button type="submit" disabled={pending} className={button}>{pending ? 'Sending' : 'Ask for a fresh quote'}</button><Said s={s} /></form>
  )
}

/** Add a promo code to the quote, or take it off. */
export function PromoForm({ token, code }: { token: string; code: string | null }) {
  const [s, run, pending] = useActionState(applyPromo, start)
  return (
    <form action={run} className="mt-4 space-y-2" data-testid="promo">
      <input type="hidden" name="token" value={token} />
      {code ? (<><input type="hidden" name="remove" value="1" /><p className="text-sm text-black">Code <strong>{code}</strong> is on this quote.</p>
        <button type="submit" disabled={pending} className={quietButton}>Take the code off</button></>) : (<>
        <label htmlFor="promo-code" className="block text-sm font-semibold text-black">Promo code</label>
        <div className="flex gap-2"><input id="promo-code" name="code" maxLength={24} autoCapitalize="characters" className="min-h-[48px] w-full max-w-[220px] rounded-xl border border-border bg-white px-3 uppercase text-black" />
          <button type="submit" disabled={pending} className={quietButton}>Apply</button></div></>)}
      <Said s={s} />
    </form>
  )
}

const KINDS: Array<[string, string]> = [['move_run', 'Move to another run date'], ['extra_run', 'Add an extra run'], ['cancel', 'Cancel this slot'], ['other', 'Something else']]
/** Ask to move the slot, add an extra run, cancel, or change something else. */
export function ChangeForm({ token, runs, paid, refund }: { token: string; runs: Array<{ id: string; label: string }>; paid: boolean; refund: string | null }) {
  const [s, run, pending] = useActionState(askChange, start)
  const [kind, setKind] = useState('move_run')
  if (s.ok && s.message) return <p role="status" className="mt-3 text-sm font-semibold text-emerald-800">{s.message}</p>
  const kinds = KINDS.filter(([k]) => k !== 'extra_run' || paid)
  return (
    <form action={run} className="mt-3 space-y-3" data-testid="change-form">
      <input type="hidden" name="token" value={token} />
      <fieldset><legend className="text-sm font-semibold text-black">What would you like?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">{kinds.map(([k, label]) => (
          <label key={k} className="flex items-center gap-2 text-sm text-black"><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="h-5 w-5 accent-brand-dark" />{label}</label>))}</div>
      </fieldset>
      {(kind === 'move_run' || kind === 'extra_run') && (runs.length ? (
        <div><label htmlFor="change-run" className="block text-sm font-semibold text-black">Run date</label>
          <select id="change-run" name="run_id" required className="mt-1 min-h-[48px] w-full rounded-xl border border-border bg-white px-3 text-black">{runs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
      ) : <p className="text-sm text-mid">No other run in your area has room right now. Tell us under Something else and we find a date.</p>)}
      {kind === 'cancel' && <p className="text-sm text-black">{refund ? `By our cancellation terms, ${refund} comes back to you.` : 'Nothing was paid, so your request is cancelled at once.'}</p>}
      <div><label htmlFor="change-note" className="block text-sm font-semibold text-black">{kind === 'other' ? 'What should we change?' : 'Anything we should know (optional)'}</label>
        <textarea id="change-note" name="note" rows={2} maxLength={1000} required={kind === 'other'} className="mt-1 w-full rounded-xl border border-border bg-white p-3 text-base text-black" /></div>
      <button type="submit" disabled={pending} className={kind === 'cancel' ? quietButton : button}>{kind === 'cancel' ? 'Cancel this slot' : 'Send my request'}</button>
      <Said s={s} />
    </form>
  )
}

/** Answer the question of our team on an open request. */
export function QuestionAnswer({ token }: { token: string }) {
  const [s, run, pending] = useActionState(answerQuestion, start)
  if (s.ok && s.message) return <p role="status" className="mt-3 text-sm font-semibold text-emerald-800">{s.message}</p>
  return (
    <form action={run} className="mt-3 space-y-2" data-testid="question-answer"><input type="hidden" name="token" value={token} />
      <label htmlFor="info-answer" className="block text-sm font-semibold text-black">Your answer</label>
      <textarea id="info-answer" name="answer" rows={3} required minLength={2} maxLength={2000} className="w-full rounded-xl border border-border bg-white p-3 text-base text-black" />
      <button type="submit" disabled={pending} className={button}>{pending ? 'Sending' : 'Send my answer'}</button><Said s={s} /></form>
  )
}

/** Report a problem on a booked slot: what to do now shows at once, before anything is sent. */
export function ProblemForm({ token }: { token: string }) {
  const [s, run, pending] = useActionState(reportProblem, start)
  const [kind, setKind] = useState<ProblemKind | null>(null)
  if (s.ok && s.message) return <p role="status" className="mt-3 text-sm font-semibold text-emerald-800">{s.message}</p>
  return (
    <form action={run} className="mt-3 space-y-3" data-testid="problem-form"><input type="hidden" name="token" value={token} />
      <fieldset><legend className="text-sm font-semibold text-black">What is it about?</legend>
        <div className="mt-1 grid gap-x-4 sm:grid-cols-2">{PROBLEM_KINDS.map((k) => <label key={k} className="flex min-h-[44px] items-center gap-3 text-base text-black"><input type="radio" name="kind" value={k} required checked={kind === k} onChange={() => setKind(k)} className="h-5 w-5 accent-brand-dark" />{PROBLEMS[k].label}</label>)}</div></fieldset>
      {kind && <>
        <p role="status" className={`rounded-xl border p-3 text-sm text-black ${kind === 'safety' ? 'border-red-300 bg-red-50 font-semibold' : 'border-border bg-white'}`}>{PROBLEMS[kind].help}</p>
        <div><label htmlFor="problem-body" className="block text-sm font-semibold text-black">What happened</label>
          <textarea id="problem-body" name="body" rows={4} required minLength={3} maxLength={4000} className="mt-1 w-full rounded-xl border border-border bg-white p-3 text-base text-black" /></div>
        <button type="submit" disabled={pending} className={button}>{pending ? 'Sending' : 'Send my report'}</button></>}
      <Said s={s} /></form>
  )
}

/** Accept the new run date we propose, or keep the one you have. */
export function OfferAnswer({ token }: { token: string }) {
  const [s, run, pending] = useActionState(answerOffer, start)
  if (s.ok && s.message) return <p role="status" className="mt-3 text-sm font-semibold text-emerald-800">{s.message}</p>
  return (
    <form action={run} className="mt-4 flex flex-wrap gap-3" data-testid="offer-answer"><input type="hidden" name="token" value={token} />
      <button type="submit" name="accept" value="1" disabled={pending} className={button}>Move my slot</button>
      <button type="submit" name="accept" value="0" disabled={pending} className={quietButton}>Keep my date</button><Said s={s} /></form>
  )
}

/** Approve the proof, or say what to change. */
export function ProofAnswer({ token }: { token: string }) {
  const [s, run, pending] = useActionState(answerProof, start)
  if (s.ok && s.message) return <p role="status" className="mt-3 text-sm font-semibold text-emerald-800">{s.message}</p>
  return (
    <div className="mt-4 space-y-4" data-testid="proof-answer" data-guide="advertiser-proof">
      <form action={run}><input type="hidden" name="token" value={token} /><input type="hidden" name="answer" value="approve" />
        <button type="submit" disabled={pending} className={button}>Approve the proof</button></form>
      <form action={run} className="space-y-2"><input type="hidden" name="token" value={token} /><input type="hidden" name="answer" value="change" />
        <label htmlFor="proof-note" className="block text-sm font-semibold text-black">What should we change?</label>
        <textarea id="proof-note" name="note" rows={3} maxLength={1000} className="w-full rounded-xl border border-border bg-white p-3 text-base text-black" />
        <button type="submit" disabled={pending} className={quietButton}>Ask for changes</button></form>
      <Said s={s} />
    </div>
  )
}
