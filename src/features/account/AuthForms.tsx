'use client'

import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import Link from 'next/link'
import { useActionState, useEffect, useState, type ReactNode } from 'react'
import { resetBotCheck, SentNotice, Trap, Turnstile } from '@/features/site/forms'
import { btn } from '@/features/site/Parts'
import { emailLink, newPassword, resetPassword, saveProfile, signIn, signUp, type FormState } from '@/server/actions/account'

// The advertiser sign-in forms. Each keeps what was typed, says what is missing beside the button, and shows the
// server's answer in plain words.
const start: FormState = { ok: true, message: '' }
export const field = 'min-h-[48px] w-full rounded-xl border border-border bg-white px-4 text-base text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'
const label = 'mb-1.5 block text-sm font-semibold text-black'

function Note({ state }: { state: FormState }) {
  return state.message ? <p role={state.ok ? 'status' : 'alert'} className={`text-sm ${state.ok ? 'font-medium text-emerald-800' : 'font-semibold text-red-700'}`}>{state.message}</p> : null
}

function Password({ id, name = 'password', autoComplete, text }: { id: string; name?: string; autoComplete: string; text: string }) {
  const [show, setShow] = useState(false)
  return (
    <div>
      <label htmlFor={id} className={label}>{text}</label>
      <div className="relative">
        <input id={id} name={name} type={show ? 'text' : 'password'} autoComplete={autoComplete} required minLength={autoComplete === 'new-password' ? 10 : 1} maxLength={autoComplete === 'new-password' ? 72 : 200} className={`${field} pr-20`} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} className="absolute right-2 top-1/2 min-h-[36px] -translate-y-1/2 rounded-lg px-3 text-sm font-semibold text-brand-dark">{show ? 'Hide' : 'Show'}<span className="sr-only"> password</span></button>
      </div>
    </div>
  )
}

function Email({ id, value }: { id: string; value?: string }) {
  return (<div><label htmlFor={id} className={label}>Email address</label><input id={id} name="email" type="email" autoComplete="email" inputMode="email" required maxLength={254} defaultValue={value ?? ''} className={field} /><AppleRelayNote inputId={id} className="text-xs text-gray-600" /></div>)
}

/** The bot check and the hidden trap field, on every public sign-in form. A new widget answer is asked for after each reply. */
function BotFields({ state }: { state: FormState }) {
  const [token, setToken] = useState('')
  const [trap, setTrap] = useState('')
  useEffect(() => { if (state.message) resetBotCheck() }, [state])
  return (<><Trap value={trap} onChange={setTrap} /><input type="hidden" name="cf-turnstile-response" value={token} /><Turnstile onToken={setToken} /></>)
}

export function SignInForm({ next, password, link }: { next: string; password: boolean; link: boolean }) {
  const [state, run, pending] = useActionState(signIn, start)
  const [linkState, runLink, linkPending] = useActionState(emailLink, start)
  const [mode, setMode] = useState<'password' | 'link'>(password ? 'password' : 'link')
  return (
    <div className="space-y-6">
      {password && link && (
        <div role="group" aria-label="How to sign in" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-2 rounded-xl bg-cream p-1">
          {(['password', 'link'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-[44px] rounded-lg text-sm font-semibold ${mode === m ? 'bg-white text-black shadow-sm' : 'text-mid'}`}>{m === 'password' ? 'Password' : 'Email me a link'}</button>)}
        </div>)}
      {mode === 'password' ? (
        <form action={run} className="relative space-y-4" data-testid="sign-in-form">
          <input type="hidden" name="next" value={next} />
          <Email id="si-email" value={state.fields?.email} />
          <Password id="si-password" autoComplete="current-password" text="Password" />
          <BotFields state={state} />
          <Note state={state} />
          <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`${btn} w-full disabled:opacity-60`}>{pending ? 'Signing in' : 'Sign in'}</button>
          <p className="text-sm text-mid"><Link href="/reset-password" className="font-semibold text-brand-dark underline underline-offset-2">Forgot your password</Link></p>
        </form>
      ) : (
        <form action={runLink} className="relative space-y-4" data-testid="link-form">
          <input type="hidden" name="next" value={next} />
          <Email id="sl-email" value={linkState.fields?.email} />
          <BotFields state={linkState} />
          <Note state={linkState} />
          <button type="submit" disabled={linkPending} title={linkPending ? 'One moment: this is still working.' : undefined} className={`${btn} w-full disabled:opacity-60`}>{linkPending ? 'Sending' : 'Email me a sign-in link'}</button>
        </form>)}
    </div>
  )
}

export function SignUpForm() {
  const [state, run, pending] = useActionState(signUp, start)
  if (state.ok && state.message) return <SentNotice className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">{state.message}</SentNotice>
  return (
    <form action={run} className="relative space-y-4" data-testid="sign-up-form">
      <div><label htmlFor="su-name" className={label}>Your name</label><input id="su-name" name="name" autoComplete="name" required maxLength={120} defaultValue={state.fields?.name ?? ''} className={field} /></div>
      <Email id="su-email" value={state.fields?.email} />
      <p className="text-sm text-mid">We email you a link. Open it, and you choose your password there.</p>
      <BotFields state={state} />
      <Note state={state} />
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`${btn} w-full disabled:opacity-60`}>{pending ? 'Sending the link' : 'Create my account'}</button>
      <p className="text-sm text-mid">By creating an account you agree to our <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</p>
    </form>
  )
}

export function ResetForm() {
  const [state, run, pending] = useActionState(resetPassword, start)
  return (
    <form action={run} className="relative space-y-4" data-testid="reset-form">
      <Email id="rp-email" value={state.fields?.email} />
      <BotFields state={state} />
      <Note state={state} />
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`${btn} w-full disabled:opacity-60`}>{pending ? 'Sending' : 'Email me a link'}</button>
    </form>
  )
}

export function NewPasswordForm() {
  const [state, run, pending] = useActionState(newPassword, start)
  return (
    <form action={run} className="space-y-4">
      <Password id="np-password" autoComplete="new-password" text="Password (10 characters or more)" />
      <Note state={state} />
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`${btn} w-full disabled:opacity-60`}>{pending ? 'Saving' : 'Save my password'}</button>
    </form>
  )
}

export function ProfileForm({ name, business, phone, children }: { name: string; business: string; phone: string; children?: ReactNode }) {
  const [state, run, pending] = useActionState(saveProfile, start)
  return (
    <form action={run} className="grid gap-4 sm:grid-cols-2">
      <div><label htmlFor="pf-name" className={label}>Your name</label><input id="pf-name" name="name" autoComplete="name" required maxLength={120} defaultValue={name} className={field} /></div>
      <div><label htmlFor="pf-business" className={label}>Business name</label><input id="pf-business" name="business_name" autoComplete="organization" maxLength={160} defaultValue={business} className={field} /></div>
      <div><label htmlFor="pf-phone" className={label}>Phone</label><input id="pf-phone" name="phone" type="tel" autoComplete="tel" maxLength={32} defaultValue={phone} className={field} /></div>
      <div className="flex flex-col justify-end gap-2">{children}<Note state={state} /><button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`${btn} disabled:opacity-60`}>{pending ? 'Saving' : 'Save my details'}</button></div>
    </form>
  )
}
