import Link from 'next/link'
import { readResults } from '@/server/results'

/** One line under a request in the account: what the piece did so far, or that its QR code still leads nowhere. */
export async function AccountResults({ token, status }: { token: string; status: string }) {
  if (['requested', 'quoted', 'cancelled'].includes(status)) return null
  const r = await readResults({ token }).catch(() => null); if (!r) return null
  const n = r.results, set = !!r.url || r.page?.status === 'live', many = (v: number, one: string, more: string) => `${v.toLocaleString('en-CA')} ${v === 1 ? one : more}`
  return <p className="mt-4 rounded-xl bg-white p-3 text-sm text-black ring-1 ring-inset ring-black/5" data-testid="account-results">{n.scans + n.enquiries + n.calls > 0 ? <><strong>{many(n.scans, 'scan', 'scans')}</strong>, {many(n.enquiries, 'enquiry', 'enquiries')}, {many(n.calls, 'tap on call', 'taps on call')}. </> : set ? 'Your QR code is ready. Scans show here. ' : 'Your QR code has no address yet. '}
    <Link href={`/my-request/${token}#results`} className="font-semibold text-brand-dark underline underline-offset-2">{set ? 'See results' : 'Set it now'}</Link></p>
}
