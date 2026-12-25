import { CONSENT_TEXT } from '@almash/kit/esign'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { SignForm } from '@/features/documents/SignForm'
import { Page } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { meta } from '@/lib/page-meta'
import { signAllowed, signDoc } from '@/server/sign-doc'

export const metadata = meta({ title: 'Document to sign', description: 'A document from AdRunners to read, fill in and sign. This page is private to the person who got the link.', path: '/sign', noindex: true })

// The signer's page (0110), opened by the private link in their email only. After a withdrawal the link shows nothing.
export default async function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!(await signAllowed('view', await headers()))) return <Page tag="Private document" title="One moment" trail={[['Home', '/'], ['Document to sign']]} path="/sign" lead="Too many tries from this address. Wait a little, then open the link again.">{null}</Page>
  const d = await signDoc(token)
  if (!d) notFound()
  if (d.status === 'expired') return <Page tag="Private document" title="This link has ended" trail={[['Home', '/'], ['Document to sign']]} path="/sign" lead="Reply to our email and we send you a new link.">{null}</Page>
  const signed = d.status === 'signed'
  return (
    <Page tag={`Document ${d.number}`} title={d.title} trail={[['Home', '/'], ['Document to sign']]} path="/sign" lead={signed ? `Signed ${calendarDay(d.signed_at!)}. Thank you, ${d.signer_name.split(' ')[0]}.` : `For ${d.signer_name}. Read it, fill in your places and sign by ${calendarDay(d.expires_at)}.`}>
      {signed ? (
        <div className="rounded-2xl border border-border bg-cream p-5 sm:p-6" data-testid="sign-done">
          {d.filed ? <><p className="text-black">Your signed copy is ready, with its certificate. We emailed you this link too.</p><a href={`/api/sign/${token}`} className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep">Download the signed PDF</a></>
            : <p role="status" className="text-black">We are making your signed copy. We email you the link to it in a few minutes, and you can close this page.</p>}
        </div>
      ) : <SignForm token={token} doc={d} today={calendarDay(new Date().toISOString())} consent={CONSENT_TEXT} />}
    </Page>
  )
}
