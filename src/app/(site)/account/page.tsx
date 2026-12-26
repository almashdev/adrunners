import { AccountResults } from '@/features/results/AccountResults'
import Link from 'next/link'
import { AdvertiserGuide } from '@/features/guide-me/Help'
import { ArtworkUpload } from '@/features/account/ArtworkUpload'
import { SignOutForm } from '@/features/uploads/SignOutForm'
import { fileSize } from '@/lib/file-size'
import { ProfileForm } from '@/features/account/AuthForms'
import { ProofAnswer } from '@/features/pay/QuoteActions'
import { NOTICE_TITLE, isEmailCode } from '@/emails/catalogue'
import { StillToPay } from '@/features/pay/StillToPay'
import { dollarsCents } from '@/lib/money'
import { runDate } from '@/features/request/OpenRuns'
import { btn, card, h2, Page } from '@/features/site/Page'
import { OWN_WORDS, RequestSteps } from '@/features/request/RequestSteps'
import { rewardLines } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'
import { setting, writeTo } from '@/lib/site-types'
import { requireAccount } from '@/server/account'
import { forgetCard, signOut, signOutEverywhere } from '@/server/actions/account'
import { DeleteAccount } from '@/features/account/DeleteAccount'
import { siteData } from '@/server/site'
import { AccountMore, AccountTop } from '@/features/choices/AccountSections'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your AdRunners Account', description: 'Your AdRunners account: every slot request with its status and run date, your artwork, signed documents, discounts, saved card and details.', path: '/account', noindex: true })

const WORDS: Record<string, string> = { requested: 'Received. We are on it.', quoted: 'Quote ready. Pay to book.', booked: 'Paid and booked on the run.', artwork_ok: 'Artwork approved.', printed: 'Printed.', delivered: 'Delivered.', cancelled: 'Cancelled.' }
const ART: Record<string, string> = { missing: 'Not received yet', received: 'Received, being checked', approved: 'Approved' }

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [account, site, q] = await Promise.all([requireAccount(), siteData(), searchParams])
  const maxMb = Math.min(Number(site.settings.artwork_max_mb) || 25, 25)
  return (
    <Page tag="Your account" title={account.name ? `Hello, ${account.name.split(' ')[0]}` : 'Your account'} trail={[['Home', '/'], ['Your account']]} path="/account">
      <StillToPay owed={account.owed} site={site} />
      <AccountTop />
      <p className="mb-4"><AdvertiserGuide /></p>
      {q.saved === 'password' && <p role="status" className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">Your new password is saved.</p>}
      <h2 className={h2}>Your slot requests</h2>
      {account.bookings.length === 0 ? (
        <div className={`${card} mt-4 max-w-xl`}><p className="text-sm text-mid">No slot requests yet. Requests sent with {account.email} appear here.</p><Link href="/request" className={`${btn} mt-4`}>Send a slot request</Link></div>
      ) : (
        <ul className="mt-4 grid items-start gap-5 lg:grid-cols-2" data-testid="account-bookings">
          {account.bookings.map((b) => {
            const owes = account.owed.find((o) => o.key === b.number)?.kind === 'balance'
            return (
            <li key={b.id} className={card}>
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-display text-lg font-bold text-black">Request {b.number}</h3><p className="text-sm font-semibold text-brand-dark">{(b.own_prints && OWN_WORDS[b.status]) || (owes && b.status === 'booked' ? 'Booked on the run. A part is still to pay.' : WORDS[b.status] ?? b.status)}</p></div>
              <div className="mt-4 [&>div]:mb-4"><RequestSteps status={b.status} proof={b.proof_status} own={b.own_prints} /></div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div><dt className="font-semibold text-mid">Area</dt><dd className="text-black">{b.area ?? 'To be confirmed'}</dd></div>
                <div><dt className="font-semibold text-mid">Run date</dt><dd className="text-black">{b.run_date ? runDate(b.run_date) : 'To be confirmed'}</dd></div>
                <div><dt className="font-semibold text-mid">Slot</dt><dd className="text-black">{b.slot_type}</dd></div>
                <div><dt className="font-semibold text-mid">{b.own_prints ? 'Pieces' : 'Artwork'}</dt><dd className="text-black">{b.own_prints ? 'You bring them, printed' : ART[b.artwork_status] ?? b.artwork_status}</dd></div>
                {b.quote_cents ? <div><dt className="font-semibold text-mid">{owes ? 'Total, with HST' : b.paid_at ? 'Paid' : 'Quote, with HST'}</dt><dd className="text-black">{dollarsCents(b.quote_cents + (b.tax_cents ?? 0))}</dd></div> : null}
                {(owes || !b.paid_at) && b.quote_cents && b.balance_cents > 0 && b.balance_cents < b.quote_cents + (b.tax_cents ?? 0) ? <div><dt className="font-semibold text-mid">Left to pay</dt><dd className="text-black">{dollarsCents(b.balance_cents)}</dd></div> : null}
                {b.campaign ? <div><dt className="font-semibold text-mid">Campaign</dt><dd className="text-black">{b.campaign}</dd></div> : null}
              </dl>
              {b.status === 'quoted' && !b.paid_at && <p className="mt-3 text-sm"><Link href={`/my-request/${b.token}`} className="font-semibold text-brand-dark underline underline-offset-2">Pay and book {b.number}</Link></p>}
              {b.files.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm">{b.files.map((f) => <li key={f.id}><a href={`/api/artwork/${f.id}`} className="font-medium text-brand-dark underline underline-offset-2">{f.label || 'Artwork file'}</a> <span className="text-mid">({fileSize(f.bytes)})</span></li>)}</ul>)}
              {b.proof_status === 'sent' && <div className="mt-4 rounded-xl border border-border bg-white p-4"><p className="text-sm font-semibold text-black">Your proof is ready. Download it above, check it, then answer.</p><ProofAnswer token={b.token} /></div>}
              {!b.own_prints && !['printed', 'delivered', 'cancelled'].includes(b.status) && b.artwork_status !== 'approved' && <div className="mt-4"><ArtworkUpload bookingId={b.id} maxMb={maxMb} /></div>}
              <AccountResults token={b.token} status={b.status} />
              <p className="mt-3 flex flex-wrap gap-x-4 text-sm"><Link href={`/my-request/${b.token}`} className="text-brand-dark underline underline-offset-2" data-guide="advertiser-request-open">Open request {b.number}</Link>{['printed', 'delivered'].includes(b.status) ? <Link href={`/my-request/${b.token}#delivery`} className="text-brand-dark underline underline-offset-2">Delivery proof</Link> : null}{b.quote_cents ? <a href={`/api/receipt?n=${b.number}`} className="text-brand-dark underline underline-offset-2">{b.paid_at ? 'Receipt (PDF)' : 'Invoice (PDF)'}</a> : null}</p>
            </li>)})}
        </ul>)}
      <div className="mt-4 lg:columns-2 lg:gap-8 [&>*]:break-inside-avoid [&>div]:max-w-none [&>h2]:!mt-0 [&>h2]:break-after-avoid [&>h2]:pt-8 [&>ul]:max-w-none">
      <h2 id="updates" className={`${h2} mt-12 scroll-mt-24`}>Updates</h2>
      {account.notices.length === 0 ? <p className={`${card} mt-4 max-w-2xl text-sm text-mid`}>No updates yet. Every email we send you is listed here.</p> : (
        <ul className={`${card} mt-4 max-w-2xl divide-y divide-border text-sm`} data-testid="account-updates">
          {account.notices.map((n, i) => <li key={i} className="flex justify-between gap-4 py-2"><span className="text-black">{(isEmailCode(n.code) && NOTICE_TITLE[n.code]) || 'Update'}{n.number ? `, ${n.number}` : ''}</span><span className="text-mid">{new Date(n.at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Toronto' })}</span></li>)}
        </ul>)}
      {account.rewards && (<>
        <h2 className={`${h2} mt-12`}>Repeat advertiser saving</h2>
        <div className={`${card} mt-4 max-w-2xl space-y-1 text-sm`} data-testid="account-rewards">{rewardLines(account.rewards).map((t, i) => <p key={t} className={i ? 'text-mid' : 'font-semibold text-black'}>{t}</p>)}</div></>)}
      {account.promos.length > 0 && (<>
        <h2 className={`${h2} mt-12`}>Your discounts</h2>
        <ul className={`${card} mt-4 max-w-2xl divide-y divide-border text-sm`} data-testid="account-promos">
          {account.promos.map((p) => <li key={p.code} className="flex flex-wrap justify-between gap-4 py-2"><span className="text-black"><strong>{p.code}</strong>: {p.label}</span><span className="text-mid">{p.ends_at ? `Use by ${new Date(p.ends_at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Toronto' })}` : ''}</span></li>)}
        </ul><p className="mt-2 text-sm text-mid">Add a code to a slot request, or to your quote before you pay.</p></>)}
      <h2 id="documents" className={`${h2} mt-12`}>Documents</h2>
      <div className={`${card} mt-4 max-w-2xl`}>
        {account.documents.length === 0 ? <p className="text-sm text-mid">Your signed advertising terms appear here after you pay a quote.</p> : (
          <ul className="divide-y divide-border text-sm" data-testid="account-documents">{account.documents.map((d) => <li key={d.id} className="flex justify-between gap-4 py-2">
            <a href={`/api/documents/${d.id}`} className="font-medium text-brand-dark underline underline-offset-2">{d.kind.includes('advertising_terms') ? `Signed advertising terms, ${d.subject}` : `${d.subject}`}</a>
            <span className="text-mid">{new Date(d.created_at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Toronto' })}</span></li>)}</ul>)}
      </div>
      <h2 className={`${h2} mt-12`}>Saved card</h2>
      <div className={`${card} mt-4 max-w-2xl`} data-testid="saved-card">
        {account.saved_card?.last4 ? (<div className="flex flex-wrap items-center justify-between gap-4"><p className="text-sm text-black">{(account.saved_card.brand ?? 'Card').replace(/^./, (c) => c.toUpperCase())} ending {account.saved_card.last4}, kept for one-tap payment of your next quote.</p>
          <form action={forgetCard}><button type="submit" className="inline-flex min-h-[48px] items-center rounded-xl border border-border bg-white px-6 font-semibold text-black hover:border-mid">Remove my saved card</button></form></div>)
          : <p className="text-sm text-mid">No card is kept. When you pay a quote, you can choose to keep your card for your next campaign.</p>}
      </div>
      <AccountMore />
      </div>
      <h2 id="details" className={`${h2} mt-12 scroll-mt-24`}>Your details</h2>
      <div className={`${card} mt-4`}>
        <p className="mb-4 text-sm text-mid">Signed in as {account.email}.</p>
        <ProfileForm name={account.name ?? ''} business={account.business_name ?? ''} phone={account.phone ?? ''} />
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <SignOutForm action={signOut}><button type="submit" className="inline-flex min-h-[48px] items-center rounded-xl border border-border bg-white px-6 font-semibold text-black hover:border-mid">Sign out</button></SignOutForm>
        <SignOutForm action={signOutEverywhere}><button type="submit" className="inline-flex min-h-[48px] items-center rounded-xl border border-border bg-white px-6 font-semibold text-black hover:border-mid">Sign out everywhere</button></SignOutForm>
        <Link href="/reset-password" className="text-sm font-semibold text-brand-dark underline underline-offset-2">Change my password</Link>
        <p className="text-sm text-mid">Questions? Write to <a className="underline" href={writeTo(setting(site, 'support_email')).href}>{writeTo(setting(site, 'support_email')).text}</a>.</p>
      </div>
      <details className={`${card} mt-12 max-w-2xl`}>
        <summary className="cursor-pointer font-display text-lg font-bold text-black">Delete my account</summary>
        <div className="mt-4"><DeleteAccount /></div>
      </details>
    </Page>
  )
}
