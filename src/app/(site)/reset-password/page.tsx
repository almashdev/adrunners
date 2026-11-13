import Link from 'next/link'
import { ResetForm } from '@/features/account/AuthForms'
import { card, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Reset Your Password', description: 'Ask for a link to choose a new password for your AdRunners account. The link is sent to your email address.', path: '/reset-password', noindex: true })

export default function ResetPage() {
  return (
    <Page tag="Your account" title="Choose a new password" trail={[['Home', '/'], ['Sign in', '/sign-in'], ['New password']]} path="/reset-password" lead="Tell us your email address and we send a link that lets you choose a new password.">
      <div className={`${card} max-w-md`}><ResetForm /></div>
      <p className="mt-6 text-sm text-mid">Remembered it? <Link href="/sign-in" className="font-semibold text-brand-dark underline underline-offset-2">Sign in</Link>.</p>
    </Page>
  )
}
