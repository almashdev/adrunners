import '@almash/kit/sign-docs/sign-docs.css'
import { CONSENT_TEXT } from '@almash/kit/esign'
import { signDay } from '@almash/kit/sign-docs'
import { SignDocument } from '@almash/kit/sign-docs/SignForm'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { KeepTyped } from '@/features/documents/KeepTyped'
import { SIGN_WORDS } from '@/features/documents/words'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { signDocs } from '@/server/sign-docs'

export const metadata = meta({ title: 'Document to sign', description: 'A document from AdRunners to read, fill in and sign. This page is private to the person who got the link.', path: '/sign', noindex: true })
const Frame = ({ tag = 'Private document', title, lead, children }: { tag?: string; title: string; lead: string; children?: ReactNode }) => (
  <Page tag={tag} title={title} trail={[['Home', '/'], ['Document to sign']]} path="/sign" lead={lead}>{children}</Page>)

// The signer's page (REQ-112), opened by the private link in their email only. A wrong, cut-off or withdrawn link says what to do
// and nothing about the document.
export default async function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const d = /^[0-9a-f]{64}$/.test(token) ? await signDocs.open(token, await headers()) : null
  if (d === 'limited') return <Frame title="One moment" lead="Too many tries from this address. Wait a little, then open the link again." />
  if (!d) return <Frame title="This link does not work" lead="It is not complete, or the document was withdrawn. Reply to the email it came with and we send you a new link." />
  if (d.status === 'expired') return <Frame title="This link has ended" lead="Reply to our email and we send you a new link." />
  return (
    <Frame tag={`Document ${d.number}`} title={d.title} lead={d.status === 'open' ? `For ${d.name}. Read it, fill in your places and sign by ${signDay(d.until, SIGN_WORDS.timeZone)}.` : `For ${d.name}.`}>
      <KeepTyped id={`sign:${d.number}`}><SignDocument token={token} doc={d} timeZone={SIGN_WORDS.timeZone} consent={CONSENT_TEXT} /></KeepTyped>
    </Frame>
  )
}
