import { publicEnv } from '@/lib/public-env'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { isLinkToken, linkTokenHash, payLinkFacts } from '@almash/kit/payments'
import { runDate } from '@/features/request/OpenRuns'
import { StripeCard } from '@/features/pay/StripeCard'
import { ETransferPay } from '@/features/pay/ETransferPay'
import { TestCard } from '@/features/pay/TestCard'
import { card, Page } from '@/features/site/Page'
import { payDb, payments } from '@/integrations/payments'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { rpc } from '@/server/db'
import { settlePayment } from '@/server/actions/pay'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Pay for Your AdRunners Slot', description: 'Pay for your AdRunners slot securely by card. Your card details go straight to our payment provider and your slot is booked at once.', path: '/pay', noindex: true })

interface View { number: string; token: string; status: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; quote_cents: number; tax_cents: number; total_cents: number }

// The card page. The pay link is the key: it lasts two hours and shows no contact details. Paying books the slot.
export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ back?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams])
  if (!isLinkToken(token)) notFound()
  let f = await payLinkFacts(payDb, token)
  if (!f) notFound()
  // back from the bank's own check (3-D Secure): read the payment again
  if (sp.back && f.status === 'open') { await settlePayment(token); f = (await payLinkFacts(payDb, token)) ?? f }
  const v = await rpc<View | null>('pay_view', { p_token_sha256: await linkTokenHash(token) })
  if (!v) notFound()
  let setup: ReturnType<typeof payments> | null = null
  try { setup = payments() } catch { setup = null }
  const total = dollarsCents(v.total_cents)
  const intent = setup && f.status === 'open' && f.intent_id ? await setup.adapter.retrieveIntent(f.intent_id).catch(() => null) : null
  const nonce = (await headers()).get('x-nonce') ?? undefined
  const pk = publicEnv().stripePublishableKey
  const rows: Array<[string, string | null]> = [['Request', v.number], ['Area', v.area], ['Run date', v.run_date ? runDate(v.run_date) : null], ['Slot', v.slot_type],
    ['Doors', v.quantity ? v.quantity.toLocaleString('en-CA') : null], ['Price', dollarsCents(v.quote_cents)], ['HST', dollarsCents(v.tax_cents)], ['Total', total]]
  return (
    <Page tag="Payment" title={f.status === 'paid' ? 'You are booked' : 'Pay for your slot'} trail={[['Home', '/'], ['Payment']]} path="/pay">
      <div className="grid max-w-3xl gap-6">
        <div className={card}>
          <dl className="divide-y divide-border">{rows.filter((x): x is [string, string] => !!x[1]).map(([k, val]) => (<div key={k} className="flex justify-between gap-6 py-2.5"><dt className="text-sm font-semibold text-mid">{k}</dt><dd className="text-right text-sm font-medium text-black">{val}</dd></div>))}</dl>
        </div>
        {f.status === 'paid' ? (
          <div role="status" data-testid="paid" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-900">
            <p className="font-semibold">Paid: {total}. Slot {v.number} is booked on the run.</p>
            <p className="mt-2">Your receipt is on its way by email. Next, upload your artwork and approve the proof.</p>
            <Link href={`/my-request/${v.token}`} className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep">Open your request</Link>
          </div>
        ) : f.status !== 'open' ? (
          <div role="status" className={card}><p className="text-sm text-black">This payment link is no longer open. Start again from your request.</p>
            <Link href={`/my-request/${v.token}`} className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep">Open your request</Link></div>
        ) : (
          <div className={card}>
            <h2 className="font-display text-xl font-bold text-black">Card</h2>
            <div className="mt-4">
              {setup?.mode === 'fake' ? <TestCard link={token} total={total} />
                : setup?.provider === 'helcim' && intent?.clientSecret ? <StripeCard provider="helcim" publishableKey="" clientSecret={intent.clientSecret} link={token} total={total} />
                : setup?.provider === 'stripe' && pk && intent?.clientSecret ? <StripeCard publishableKey={pk} clientSecret={intent.clientSecret} link={token} total={total} nonce={nonce} />
                : !setup || setup.provider === 'off' ? <ETransferPay reference={v.number} amountCents={v.total_cents} />
                : <p role="alert" className="text-sm font-semibold text-red-700">The card form could not be shown. Reload the page in a moment.</p>}
            </div>
            <p className="mt-4 text-xs text-mid">Your card details go straight to our payment provider. AdRunners never sees or stores the card number.</p>
          </div>
        )}
      </div>
    </Page>
  )
}
