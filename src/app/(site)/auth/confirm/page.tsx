import { redirect } from 'next/navigation'
import { safeNext } from '@almash/kit/security'
import { btn, card, Page } from '@/features/site/Page'
import { auth, type LinkKind } from '@/integrations/auth'
import { meta } from '@/lib/page-meta'
import { setStep, startAccountSession } from '@/server/account'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Continue to Your Account', description: 'Finish signing in to your AdRunners account. This step keeps email scanners from using your one-time link.', path: '/auth/confirm', noindex: true })

const KINDS: readonly LinkKind[] = ['signup', 'magiclink', 'recovery']

// The link in an email lands here. The one-time token is used only when the person presses the button, so a mail
// scanner that opens the link does not spend it.
async function finish(f: FormData): Promise<void> {
  'use server'
  const t = String(f.get('t') ?? ''), k = String(f.get('k') ?? '') as LinkKind, next = safeNext(String(f.get('next') ?? ''), '/account')
  const a = await auth()
  if (!a || !/^[A-Za-z0-9_-]{16,200}$/.test(t) || !KINDS.includes(k)) redirect('/sign-in?why=link')
  const r = await a.verify(t, k)
  if (!r.ok) redirect('/sign-in?why=link')
  try { await startAccountSession(r.value) } catch { redirect('/sign-in?why=link') }
  // a new account from the sign-up form has no password yet: it is chosen now, by the person who proved the address
  if (k === 'recovery' || (k === 'signup' && next === '/account/password')) { await setStep('pw', r.value.accessToken, 15); redirect('/account/password') }
  redirect(next)
}

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ t?: string; k?: string; next?: string }> }) {
  const q = await searchParams
  const good = /^[A-Za-z0-9_-]{16,200}$/.test(q.t ?? '') && KINDS.includes((q.k ?? '') as LinkKind)
  if (!good) redirect('/sign-in?why=link')
  return (
    <Page tag="Your account" title={q.k === 'recovery' ? 'Choose a new password' : 'One more tap'} trail={[['Home', '/'], ['Continue']]} path="/auth/confirm">
      <form action={finish} className={`${card} max-w-md space-y-4`}>
        <input type="hidden" name="t" value={q.t} /><input type="hidden" name="k" value={q.k} /><input type="hidden" name="next" value={q.next ?? ''} />
        <p className="text-sm text-mid">{q.k === 'signup' ? `Press the button to confirm your email address${q.next === '/account/password' ? ', then choose your password' : ' and open your account'}.` : q.k === 'recovery' ? 'Press the button to continue to the new password page.' : 'Press the button to sign in.'}</p>
        <button type="submit" className={`${btn} w-full`}>{q.k === 'signup' ? 'Confirm my email' : 'Continue'}</button>
      </form>
    </Page>
  )
}
