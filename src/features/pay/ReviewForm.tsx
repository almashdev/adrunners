'use client'

import { useActionState } from 'react'
import { REVIEW_NOTE } from '@/features/site/review-words'
import { submitReview, type ReviewState } from '@/server/actions/review'

const start: ReviewState = { ok: true, message: '' }
const button = 'inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'

export function ReviewForm({ token }: { token: string }) {
  const [s, run, pending] = useActionState(submitReview, start)
  if (s.ok && s.message) return (
    <div role="status" className="space-y-3" data-testid="review-done"><p className="font-semibold text-emerald-800">{s.message}</p>
      {s.publicUrl ? <p><a className="underline text-black" href={s.publicUrl} rel="noopener noreferrer">Share it publicly too</a></p> : null}</div>)
  return (
    <form action={run} className="space-y-4" data-testid="review-form">
      <input type="hidden" name="token" value={token} />
      <fieldset className="space-y-2"><legend className="text-sm font-semibold text-black">How did the delivery go?</legend>
        <div className="flex flex-wrap gap-2">{[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-xl border border-border bg-white px-4 font-semibold text-black has-[:checked]:border-brand-dark has-[:checked]:bg-brand-light">
            <input type="radio" name="rating" value={n} required className="sr-only" />{n} {n === 1 ? 'star' : 'stars'}</label>))}</div></fieldset>
      <div><label htmlFor="review-body" className="block text-sm font-semibold text-black">Anything to add? (optional)</label>
        <textarea id="review-body" name="body" rows={4} maxLength={2000} className="mt-1 w-full rounded-xl border border-border bg-white p-3 text-base text-black" /></div>
      <p className="text-sm text-mid">{REVIEW_NOTE}</p>
      <button type="submit" disabled={pending} className={button}>Send my review</button>
      {s.message ? <p role="alert" className="text-sm font-semibold text-red-700">{s.message}</p> : null}
    </form>
  )
}
