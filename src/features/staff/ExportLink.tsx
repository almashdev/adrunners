import { Download } from 'lucide-react'
import { sbtn2 } from './styles'

/** What each role may take out of the portal as a CSV file. The database decides (app.export_rows); this only hides a button
 *  that would be refused. */
export const EXPORTS = {
  leads: { label: 'Download leads (CSV)', roles: ['admin', 'sales'] },
  advertisers: { label: 'Download advertisers (CSV)', roles: ['admin', 'sales'] },
  bookings: { label: 'Download slot requests (CSV)', roles: ['admin', 'sales', 'ops', 'finance'] },
  payments: { label: 'Download payments (CSV)', roles: ['admin', 'finance'] },
  fees: { label: 'Download fees (CSV)', roles: ['admin', 'finance'] },
} as const satisfies Record<string, { label: string; roles: readonly string[] }>
export type ExportKind = keyof typeof EXPORTS
export const isExport = (k: string): k is ExportKind => Object.hasOwn(EXPORTS, k)
export const mayExport = (kind: ExportKind, role: string): boolean => (EXPORTS[kind].roles as readonly string[]).includes(role)

/** One download button, or nothing for a role that may not export this. A plain link: the file is made when it is pressed. */
export function ExportLink({ kind, role, className = 'mb-4' }: { kind: ExportKind; role: string; className?: string }) {
  if (!mayExport(kind, role)) return null
  return <p className={className}><a href={`/staff/export/${kind}`} download className={`${sbtn2} min-h-[44px] gap-2`} data-testid={`export-${kind}`}><Download aria-hidden className="size-4" />{EXPORTS[kind].label}</a></p>
}
