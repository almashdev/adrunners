import Link from 'next/link'
import { PARTY_WORD, STATE_WORD, type DocRow } from '@/features/documents/model'
import { UploadDoc } from '@/features/documents/UploadDoc'
import { FIND, stateLine } from '@/features/documents/words'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { Badge, Empty, Panel, Table, td, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

const link = 'font-semibold text-brand-dark underline underline-offset-2'

export default async function Documents() {
  const staff = await requireStaff('/staff/documents')
  if (staff.role === 'finance') return <NotForRole title="Documents to sign" who="Sales and Operations" />
  const rows = await door<DocRow[]>(staff, 'staff_read', 'sign_docs')
  return (
    <>
      <Live topics={['sign_docs']} />
      <Title sub="Send a PDF to one person to fill in and sign. Both sides get the signed copy with its certificate.">Documents to sign</Title>
      <div className="space-y-6">
        <Panel title="Send a new document"><UploadDoc find={FIND[staff.role]!} /></Panel>
        {rows.length === 0 ? <Empty>No documents yet. Upload a PDF above to send the first one.</Empty> : (
          <Table head={['Document', 'Who signs', 'State', 'Last step']} label="Documents to sign">
            {rows.map((d) => (<tr key={d.id} data-testid="doc-row"><td className={td}><span><Link href={`/staff/documents/${d.id}`} className={link}>{d.title}</Link> <span className="text-mid">{d.number}</span></span></td>
              <td className={td}><span>{d.signer_name}<span className="block text-xs text-mid">{PARTY_WORD[d.party_kind]}</span></span></td><td className={td}><Badge status={d.state} word={STATE_WORD[d.state]} /></td><td className={td}>{stateLine(d)}</td></tr>))}
          </Table>)}
      </div>
    </>
  )
}
