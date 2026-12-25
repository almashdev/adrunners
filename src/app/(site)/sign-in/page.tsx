import Link from 'next/link'
import { redirect } from 'next/navigation'
import { customerSignInNotice } from '@almash/kit/customer-login'
import { AlmashSignInButton } from '@almash/kit/customer-login/button'
import { safeNext } from '@almash/kit/security'
import { SignInForm } from '@/features/account/AuthForms'
import { btn, cardWhite, Page } from '@/features/site/Page'
import { auth } from '@/integrations/auth'
import { AuthFrame } from '@/features/account/AuthFrame'
import { meta } from '@/lib/page-meta'
import { ORIGIN } from '@/lib/seo'
import { currentAccount } from '@/server/account'
import { googleStart } from '@/server/actions/account'
import { siteData } from '@/server/site'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Sign In to Your Account', description: 'Sign in to your AdRunners account to see your slot requests, your run dates and your artwork in one place.', path: '/sign-in', noindex: true })

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; out?: string; why?: string; almash?: string }> }) {
  const [q, site, adapter, account] = await Promise.all([searchParams, siteData(), auth(), currentAccount()])
  const next = safeNext(q.next ?? '', '/account')
  if (account) redirect(next)
  const on = (k: string) => site.settings[k] !== false
  const almash = customerSignInNotice(q.almash)
  const other = 'inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-border bg-white px-6 text-center font-semibold text-black hover:border-mid'
  const google = !!adapter && site.settings.signin_google === true && !!adapter.googleUrl(`${ORIGIN}/auth/callback`, 'x')
  return (
    <Page tag="Your account" title="Sign in" trail={[['Home', '/'], ['Sign in']]} path="/sign-in" lead="See your slot requests, your run dates and your artwork in one place.">
      <AuthFrame>
      <div className={`${cardWhite} sm:p-8`}>
        {q.out && <p role="status" className="mb-4 text-sm font-medium text-emerald-800">You are signed out.</p>}
        {q.why === 'link' && <p role="alert" className="mb-4 text-sm font-semibold text-red-700">That link has expired or was already used. Ask for a new one below.</p>}
        {q.why === 'google' && <p role="alert" className="mb-4 text-sm font-semibold text-red-700">Google sign-in did not finish. Try again, or use your email.</p>}
        {almash && <p role="status" data-testid="almash-notice" className="mb-4 rounded-xl bg-cream p-4 text-sm font-medium text-black">{almash}</p>}
        {!adapter ? <p className="text-sm text-mid">Accounts open soon. Until then, follow your request with the link in your confirmation email.</p> : (
          <>
            <SignInForm next={next} password={on('signin_password')} link={on('signin_email_link')} />
            <div className="mt-6 space-y-3 border-t border-border pt-6">
              <AlmashSignInButton next={next} className={other} label="Sign in with Almash" />
              <p className="text-sm text-mid">One login for every Almash business. We only receive your email address.</p>
              {google && <form action={googleStart}><input type="hidden" name="next" value={next} /><button type="submit" className={other}>Continue with Google</button></form>}
            </div>
          </>)}
      </div>
      {adapter && on('signin_password') && <p className="mt-6 text-sm text-mid">New here? <Link href="/sign-up" className="font-semibold text-brand-dark underline underline-offset-2">Create an account</Link>, or <Link href="/request" className="font-semibold text-brand-dark underline underline-offset-2">send a slot request</Link> first.</p>}
      {!adapter && <Link href="/request" className={`${btn} mt-6`}>Send a slot request</Link>}
      </AuthFrame>
    </Page>
  )
}
