import Link from 'next/link'
import { ArtworkUpload } from '@/features/account/ArtworkUpload'
import { fileSize } from '@/lib/file-size'
import { ProfileForm } from '@/features/account/AuthForms'
import { runDate } from '@/features/request/OpenRuns'
import { btn, card, h2, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { requireAccount } from '@/server/account'
import { signOut } from '@/server/actions/account'
import { siteData } from '@/server/site'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your AdRunners Account', description: 'Your AdRunners account: every slot request with its status and run date, your artwork files and your contact details.', path: '/account', noindex: true })

const WORDS: Record<string, string> = { requested: 'Received. We are on it.', quoted: 'Quote sent. Check your email.', booked: 'Booked on the run.', artwork_ok: 'Artwork approved.', printed: 'Printed.', delivered: 'Delivered.', cancelled: 'Cancelled.' }
const ART: Record<string, string> = { missing: 'Not received yet', received: 'Received, being checked', approved: 'Approved' }

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [account, site, q] = await Promise.all([requireAccount(), siteData(), searchParams])
  const maxMb = Math.min(Number(site.settings.artwork_max_mb) || 25, 25)
  return (
    <Page tag="Your account" title={account.name ? `Hello, ${account.name.split(' ')[0]}` : 'Your account'} trail={[['Home', '/'], ['Your account']]} path="/account">
      {q.saved === 'password' && <p role="status" className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">Your new password is saved.</p>}
      <h2 className={h2}>Your slot requests</h2>
      {account.bookings.length === 0 ? (
        <div className={`${card} mt-4 max-w-xl`}><p className="text-sm text-mid">No slot requests yet. Requests sent with {account.email} appear here.</p><Link href="/request" className={`${btn} mt-4`}>Send a slot request</Link></div>
      ) : (
        <ul className="mt-4 grid gap-5 lg:grid-cols-2" data-testid="account-bookings">
          {account.bookings.map((b) => (
            <li key={b.id} className={card}>
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-display text-lg font-bold text-black">Request {b.number}</h3><p className="text-sm font-semibold text-brand-dark">{WORDS[b.status] ?? b.status}</p></div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div><dt className="font-semibold text-mid">Area</dt><dd className="text-black">{b.area ?? 'To be confirmed'}</dd></div>
                <div><dt className="font-semibold text-mid">Run date</dt><dd className="text-black">{b.run_date ? runDate(b.run_date) : 'To be confirmed'}</dd></div>
                <div><dt className="font-semibold text-mid">Slot</dt><dd className="text-black">{b.slot_type}</dd></div>
                <div><dt className="font-semibold text-mid">Artwork</dt><dd className="text-black">{ART[b.artwork_status] ?? b.artwork_status}</dd></div>
              </dl>
              {b.files.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm">{b.files.map((f) => <li key={f.id}><a href={`/api/artwork/${f.id}`} className="font-medium text-brand-dark underline underline-offset-2">{f.label || 'Artwork file'}</a> <span className="text-mid">({fileSize(f.bytes)})</span></li>)}</ul>)}
              {!['printed', 'delivered', 'cancelled'].includes(b.status) && b.artwork_status !== 'approved' && <div className="mt-4"><ArtworkUpload bookingId={b.id} maxMb={maxMb} /></div>}
              <p className="mt-3 text-sm"><Link href={`/my-request/${b.token}`} className="text-brand-dark underline underline-offset-2">Open request {b.number}</Link></p>
            </li>))}
        </ul>)}
      <h2 className={`${h2} mt-12`}>Your details</h2>
      <div className={`${card} mt-4`}>
        <p className="mb-4 text-sm text-mid">Signed in as {account.email}.</p>
        <ProfileForm name={account.name ?? ''} business={account.business_name ?? ''} phone={account.phone ?? ''} />
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <form action={signOut}><button type="submit" className="inline-flex min-h-[48px] items-center rounded-xl border border-border bg-white px-6 font-semibold text-black hover:border-mid">Sign out</button></form>
        <Link href="/reset-password" className="text-sm font-semibold text-brand-dark underline underline-offset-2">Change my password</Link>
        <p className="text-sm text-mid">Questions? Write to <a className="underline" href={`mailto:${setting(site, 'support_email')}`}>{setting(site, 'support_email')}</a>.</p>
      </div>
    </Page>
  )
}
