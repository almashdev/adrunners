import '@almash/kit/sign-docs/sign-docs.css'
import type { DocRow } from '@almash/kit/sign-docs'
import { SignDocsList } from '@almash/kit/sign-docs/SignDocsList'
import { SignDocUpload } from '@almash/kit/sign-docs/Staff'
import { signWords } from '@/features/documents/words'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { sbtn, sinput } from '@/features/staff/styles'
import { Panel, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

// Documents to sign (REQ-112): upload any PDF, check the places the tool found, send it, and follow it until it is signed.
export default async function Documents({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const staff = await requireStaff('/staff/documents')
  if (staff.role === 'finance') return <NotForRole title="Documents to sign" who="Sales and Operations" />
  const q = String((await searchParams).q ?? '').slice(0, 60), rows = await door<DocRow[]>(staff, 'staff_read', 'sign_docs', { q }), words = signWords(staff.role)
  return (
    <>
      <Live topics={['sign_docs']} />
      <Title sub="Send a PDF to one or more people to fill in and sign. Everyone gets the signed copy with its certificate.">Documents to sign</Title>
      <div className="space-y-6">
        <Panel title="Send a new document"><SignDocUpload words={words} /></Panel>
        <form action="/staff/documents" className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs font-semibold text-mid" htmlFor="doc-q">Find a document<input id="doc-q" name="q" defaultValue={q} placeholder="Title, number, name or email" className={sinput} /></label><button className={`${sbtn} min-h-[44px]`}>Find</button></form>
        {q && !rows.length ? <p role="status" className="text-sm text-mid">No document fits that search.</p> : <SignDocsList rows={rows} words={words} />}
      </div>
    </>
  )
}
