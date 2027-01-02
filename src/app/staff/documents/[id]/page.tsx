import { sbtn2 } from '@/features/staff/styles'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import '@almash/kit/sign-docs/sign-docs.css'
import type { DocView } from '@almash/kit/sign-docs'
import { SignDoc } from '@almash/kit/sign-docs/Staff'
import { signWords } from '@/features/documents/words'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { Refusal } from '@/server/db'
import { door, requireStaff } from '@/server/staff'

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/documents/${id}`)
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound()
  if (staff.role === 'finance') return <NotForRole title="Document to sign" who="Sales and Operations" />
  // a document of another desk is "not found" for this role: the database says so
  const d = await door<DocView>(staff, 'staff_read', 'sign_doc', { id }).catch((e) => { if (e instanceof Refusal) return null; throw e })
  if (!d) notFound()
  return (
    <>
      {d.state !== 'draft' && <Live topics={['sign_docs']} />}
      <p className="mb-2 text-sm"><Link href="/staff/documents" className={sbtn2}>All documents to sign</Link></p>
      <h1 className="break-words font-display text-2xl font-extrabold tracking-tight text-black">{d.title}</h1>
      <p className="mb-5 mt-1 text-sm text-mid">{d.number}{d.by ? `, made by ${d.by}` : ''}</p>
      <SignDoc doc={d} words={signWords(staff.role)} />
    </>
  )
}
