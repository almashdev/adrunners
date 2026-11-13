import Link from 'next/link'
import { notFound } from 'next/navigation'
import { runDate } from '@/features/request/OpenRuns'
import { btn, card, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { rpc } from '@/server/db'
import { siteData } from '@/server/site'

interface Mine { number: string; status: string; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; estimate_cents: number | null; artwork_status: string }
const WORDS: Record<string, string> = { requested: 'Received. We are on it.', quoted: 'Quote sent. Check your email.', booked: 'Booked on the run.', artwork_ok: 'Artwork approved.', printed: 'Printed.', delivered: 'Delivered.', cancelled: 'Cancelled.' }

export const metadata = meta({ title: 'Your Slot Request', description: 'The status of your AdRunners slot request: the area, the run date, the slot type and what happens next.', path: '/my-request', noindex: true })

// Opened by the long token in the confirmation email. No sign-in in this release; the token is the key.
export default async function MyRequestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ sent?: string }> }) {
  const [{ token }, q, site] = await Promise.all([params, searchParams, siteData()])
  const r = /^[0-9a-f]{64}$/.test(token) ? await rpc<Mine | null>('my_request', { p_token: token }) : null
  if (!r) notFound()
  const rows: Array<[string, string | null]> = [['Request', r.number], ['Status', WORDS[r.status] ?? r.status], ['Area', r.area], ['Run date', r.run_date ? runDate(r.run_date) : 'To be confirmed'],
    ['Slot', r.slot_type], ['Doors', r.quantity ? r.quantity.toLocaleString('en-CA') : null], ['Estimate', r.estimate_cents ? `$${(r.estimate_cents / 100).toLocaleString('en-CA')}` : null],
    ['Artwork', r.artwork_status === 'missing' ? 'Not received yet' : r.artwork_status === 'received' ? 'Received' : 'Approved']]
  return (
    <Page tag="Your request" title={q.sent ? 'Your request is in' : `Request ${r.number}`} trail={[['Home', '/'], ['Your request']]} path="/my-request"
      lead={q.sent ? `Thanks. ${setting(site, 'reply_promise')} We also sent this page to your email.` : undefined}>
      <div className={`${card} max-w-xl`} data-testid="my-request">
        <dl className="divide-y divide-border">
          {rows.filter((x): x is [string, string] => !!x[1]).map(([k, v]) => (<div key={k} className="flex justify-between gap-6 py-2.5"><dt className="text-sm font-semibold text-mid">{k}</dt><dd className="text-right text-sm font-medium text-black">{v}</dd></div>))}
        </dl>
      </div>
      <p className="mt-6 max-w-xl text-sm text-mid">{setting(site, 'estimate_note')} Questions? Write to <a className="underline" href={`mailto:${setting(site, 'support_email')}`}>{setting(site, 'support_email')}</a>.</p>
      <Link href="/" className={`${btn} mt-6`}>Back to the AdRunners home page</Link>
    </Page>
  )
}
