import Link from 'next/link'
import { redirect } from 'next/navigation'
import { SignUpForm } from '@/features/account/AuthForms'
import { cardWhite, Page } from '@/features/site/Page'
import { auth } from '@/integrations/auth'
import { AuthFrame } from '@/features/account/AuthFrame'
import { meta } from '@/lib/page-meta'
import { currentAccount } from '@/server/account'
import { siteData } from '@/server/site'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Create Your AdRunners Account', description: 'Create an AdRunners account to follow your slot requests, upload artwork and see your run dates in one place.', path: '/sign-up', noindex: true })

export default async function SignUpPage() {
  const [site, adapter, account] = await Promise.all([siteData(), auth(), currentAccount()])
  if (account) redirect('/account')
  const open = !!adapter && site.settings.signin_password !== false
  return (
    <Page tag="Your account" title="Create your account" trail={[['Home', '/'], ['Create an account']]} path="/sign-up" lead="Use the email address you sent your slot request with and your requests appear in your account.">
      <AuthFrame>
      <div className={`${cardWhite} sm:p-8`}>{open ? <SignUpForm /> : <p className="text-sm text-mid">Accounts open soon. Until then, follow your request with the link in your confirmation email.</p>}</div>
      <p className="mt-6 text-sm text-mid">Already have an account? <Link href="/sign-in" className="font-semibold text-brand-dark underline underline-offset-2">Sign in</Link>.</p>
      </AuthFrame>
    </Page>
  )
}
