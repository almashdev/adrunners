import { NewPasswordForm } from '@/features/account/AuthForms'
import { card, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { requireAccount } from '@/server/account'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Choose Your Password', description: 'Choose the password for your AdRunners account. Use 10 characters or more. You stay signed in on this device.', path: '/account/password', noindex: true })

export default async function PasswordPage() {
  await requireAccount('/account/password')
  return (
    <Page tag="Your account" title="Choose your password" trail={[['Home', '/'], ['Your account', '/account'], ['Password']]} path="/account/password" lead="This page works for 15 minutes after you open the link from your email. You can also sign in with an email link and no password.">
      <div className={`${card} max-w-md`}><NewPasswordForm /></div>
    </Page>
  )
}
