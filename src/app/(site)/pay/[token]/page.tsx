import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isLinkToken, linkTokenHash, payLinkFacts, payLinkNow } from '@almash/kit/payments'
import { runDate } from '@/features/request/OpenRuns'
import { AirwallexCard } from '@/features/pay/AirwallexCard'
import { ETransferPay } from '@/features/pay/ETransferPay'
import { UseGift } from '@/features/pay/SideForms'
import { TestCard } from '@/features/pay/TestCard'
import { TransferSent } from '@/features/pay/TransferSent'
import { transferWords, type Told } from '@/features/pay/transfer-words'
import { card, Page } from '@/features/site/Page'
import { payDb, payments } from '@/integrations/payments'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { rpc } from '@/server/db'
import { settlePayment } from '@/server/actions/pay'
import { giftState } from '@/server/invoice'
import { siteData } from '@/server/site'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your AdRunners Payment', description: 'Pay AdRunners securely by card or Interac e-Transfer. Your card details go straight to our payment provider and your receipt comes by email.', path: '/pay', noindex: true })

interface View { number: string; token: string; status: string; area: string | null; run_date: string | null; slot_type?: string; quantity?: number | null; quote_cents?: number; tax_cents?: number; total_cents: number
  /** a staff page plan (0088) */ plan?: boolean; title?: string; own_prints?: boolean; tip?: boolean; reference?: string; held?: boolean; extra?: boolean; paid_up?: boolean; paid_before_cents?: number; etransfer?: Told | null
  /** an invoice or a gift card (0198): `token` opens its own page */ side?: 'invoice' | 'gift'; name?: string }

const CHECKING = <p role="status" className="text-sm text-black">Your payment is being checked. Please do not pay again. We email you when it is done.</p>

// The card page. The pay link is the key: it lasts two hours and shows no contact details. Paying books the slot.
export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ back?: string; gift?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams])
  if (!isLinkToken(token)) notFound()
  let f = await payLinkFacts(payDb, token)
  if (!f) notFound()
  // back from the bank's own check (3-D Secure): read the payment again
  if (sp.back && f.status === 'open') { await settlePayment(token); f = (await payLinkFacts(payDb, token)) ?? f }
  let setup: ReturnType<typeof payments> | null = null
  try { setup = payments() } catch { setup = null }
  // the card form, opened again when it was over, so a page opened hours later still takes the payment; one that went
  // through while nobody looked is booked here
  const now = setup ? await payLinkNow(setup.adapter, payDb, token, f, () => settlePayment(token)) : null
  f = now?.facts ?? f
  const hash = await linkTokenHash(token)
  const v = (await rpc<View | null>('pay_view', { p_token_sha256: hash })) ?? (await rpc<View | null>('plan_pay_view', { p_token_sha256: hash }))
  if (!v) notFound()
  const total = dollarsCents(v.total_cents)
  const side = v.side, it = side === 'invoice' ? `invoice ${v.number}` : side === 'gift' ? `gift card ${v.number}` : `slot ${v.number}`
  const from = side === 'invoice' ? { href: `/invoice/${v.token}`, label: 'Open the invoice', again: 'the invoice' } : side === 'gift' ? { href: `/gift-cards/${v.token}`, label: 'Open your gift card', again: 'your gift card' } : { href: `/my-request/${v.token}`, label: 'Open your request', again: 'your request' }
  const open = <Link href={from.href} className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep">{from.label}</Link>
  const rows: Array<[string, string | null]> = side ? [[side === 'invoice' ? 'Invoice' : 'Gift card', v.number], [side === 'invoice' ? 'For' : 'From', v.name ?? null], ['Already paid', v.paid_before_cents ? dollarsCents(v.paid_before_cents) : null], [v.paid_before_cents ? 'Left to pay' : 'Total', total]] : [['Request', v.number], ['Area', v.area], ['Run date', v.run_date ? runDate(v.run_date) : null], ['Slot', v.slot_type ?? null],
    ['Doors', v.quantity ? v.quantity.toLocaleString('en-CA') : null], ['Price', v.quote_cents ? dollarsCents(v.quote_cents) : null], ['HST', v.tax_cents ? dollarsCents(v.tax_cents) : null],
    ['Already paid', v.paid_before_cents ? `-${dollarsCents(v.paid_before_cents)}` : null], [v.tip ? 'Your tip' : v.paid_before_cents ? 'Left to pay' : 'Total', total]]
  // paid in another tab: this link closed, and the slot owes nothing
  const elsewhere = f.status !== 'paid' && f.status !== 'open' && !v.held && !!v.paid_up
  const off = !setup || setup.provider === 'off'
  const words = transferWords(v.etransfer)
  // e-Transfer is offered while cards are off, and beside the card form when Settings has the address
  const beside = !off && !v.plan && !!setting(await siteData(), 'etransfer_email')
  // say that the e-Transfer was sent, also after the link's two hours
  const tell = (off || beside) && !v.plan && v.status !== 'cancelled' && (
    <div className="mt-4 space-y-3">
      {words && <p role="status" data-testid="transfer-told" className="text-sm font-semibold text-black">{words.message}</p>}
      {!words?.waiting && <TransferSent link={token} amount={(v.total_cents / 100).toFixed(2)} />}
    </div>)
  // a slot is also paid with a gift card, when there are any
  const gifts = !side && !v.plan && !v.tip && f.status === 'open' && !now?.checking && !words?.waiting && (await giftState()) !== 'off'
  const used = /^[0-9]{1,8}$/.test(sp.gift ?? '') ? Number(sp.gift) : 0
  if (v.plan) return <PlanPay v={v} status={f.status} total={total} token={token} setup={setup} secret={now?.intent?.clientSecret ?? null} checking={!!now?.checking} />
  return (
    <Page tag="Payment" title={side ? (f.status === 'paid' || elsewhere ? 'Thank you' : side === 'invoice' ? 'Pay your invoice' : 'Pay for your gift card') : v.tip ? (f.status === 'paid' ? 'Thank you' : 'Leave your tip') : elsewhere ? 'This is paid already' : f.status === 'paid' ? (v.extra ? 'Thank you' : 'You are booked') : v.held ? 'We have your payment' : v.extra ? 'Pay what is left' : 'Pay for your slot'} trail={[['Home', '/'], ['Payment']]} path="/pay">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className={card}>
          <dl className="divide-y divide-border">{(elsewhere ? rows.slice(0, 5) : rows).filter((x): x is [string, string] => !!x[1]).map(([k, val]) => (<div key={k} className="flex justify-between gap-6 py-2.5"><dt className="text-sm font-semibold text-mid">{k}</dt><dd className="text-right text-sm font-medium text-black">{val}</dd></div>))}</dl>
        </div>
        {f.status === 'paid' ? (
          <div role="status" data-testid="paid" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-900">
            <p className="font-semibold">{side ? `Paid: ${total} for ${it}.${v.paid_up ? side === 'invoice' ? ' Nothing is left to pay.' : ' The card is ready to use.' : ''}` : v.extra ? `Paid: ${total} for slot ${v.number}.${v.paid_up ? ' Nothing is left to pay.' : ''}` : v.tip ? `Your tip of ${total} is paid.` : `Paid: ${total}. Slot ${v.number} is booked on the run.`}</p>
            <p className="mt-2">{side || v.extra ? 'Your receipt is on its way by email.' : v.tip ? 'It goes to the people who worked on your run. Your receipt is on its way by email.' : v.own_prints ? 'Your receipt is on its way by email. Next, send us your printed pieces.' : 'Your receipt is on its way by email. Next, upload your artwork and approve the proof.'}</p>
            {open}
          </div>
        ) : v.held ? (
          <div role="status" data-testid="held" className={card}><p className="text-sm text-black">Your payment of {total} came in after this link closed, so {v.extra ? 'it is not counted yet' : 'the slot is not booked yet'}. Your money is safe. A person {v.extra ? 'counts it' : 'books your slot'} or sends the money back, and writes to you either way.</p>
            {open}</div>
        ) : elsewhere ? (
          <div role="status" data-testid="paid" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-900"><p className="font-semibold">{it.replace(/^./, (c) => c.toUpperCase())} is paid. Nothing more was charged on this page.</p>
            {open}</div>
        ) : f.status !== 'open' ? (
          <div role="status" className={card}><p className="text-sm text-black">This payment link is no longer open. Start again from {from.again}.</p>
            {open}
            {tell}</div>
        ) : (
          <div className={card}>
            {used > 0 && <p role="status" data-testid="gift-used" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">Your gift card paid {dollarsCents(used)}. {total} is left to pay.</p>}
            <h2 className="font-display text-xl font-bold text-black">{off ? 'Interac e-Transfer' : 'Card'}</h2>
            <div className="mt-4">
              {setup?.mode === 'fake' ? <TestCard link={token} total={total} />
                : now?.checking ? CHECKING
                : setup?.provider === 'airwallex' && now?.intent?.clientSecret ? <AirwallexCard checkoutToken={now.intent.clientSecret} link={token} total={total} />
                : off ? <ETransferPay reference={v.reference ?? v.number} amountCents={v.total_cents} what={side ? `Pay for ${it}` : v.tip ? 'Send your tip' : v.extra ? 'Pay what is left' : 'Pay for your slot'} />
                : <p role="alert" className="text-sm font-semibold text-red-700">The card form could not be shown. Reload the page in a moment.</p>}
            </div>
            {off && tell}
            {!off && <p className="mt-4 text-xs text-mid">Your card details go straight to our payment provider. AdRunners never sees or stores the card number.</p>}
            {beside && (words?.waiting ? tell : (
              <details className="mt-6 border-t border-border pt-4" data-testid="etransfer-beside" open={!!words}>
                <summary className="min-h-[44px] cursor-pointer py-2 font-semibold text-brand-dark">Pay by Interac e-Transfer instead</summary>
                <div className="mt-2"><ETransferPay beside reference={v.reference ?? v.number} amountCents={v.total_cents} what="" />{tell}</div>
              </details>))}
            {gifts && <details className="mt-6 border-t border-border pt-4"><summary className="min-h-[44px] cursor-pointer py-2 font-semibold text-brand-dark">Use a gift card</summary><UseGift link={token} /></details>}
          </div>
        )}
      </div>
    </Page>
  )
}

// The first month of a staff page plan, or an overdue one with another card. The month is on as soon as it is paid.
function PlanPay({ v, status, total, token, setup, secret, checking }: { v: View; status: string; total: string; token: string; setup: ReturnType<typeof payments> | null; secret: string | null; checking: boolean }) {
  const back = <Link href="/staff/my-page#plan" className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep">Open my page</Link>
  const rows: Array<[string, string]> = [['Receipt', v.number], ['Plan', v.title ?? 'Plan'], ['HST in the price', dollarsCents(v.tax_cents ?? 0)], ['Total', total]]
  return (
    <Page tag="Payment" title={status === 'paid' ? 'Your plan is on' : 'Pay for your plan'} trail={[['Home', '/'], ['Payment']]} path="/pay">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className={card}><dl className="divide-y divide-border">{rows.map(([k, val]) => (<div key={k} className="flex justify-between gap-6 py-2.5"><dt className="text-sm font-semibold text-mid">{k}</dt><dd className="text-right text-sm font-medium text-black">{val}</dd></div>))}</dl></div>
        {status === 'paid' ? <div role="status" data-testid="paid" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-900"><p className="font-semibold">Paid: {total}. Your plan is on.</p><p className="mt-2">Your receipt is on its way by email. It renews each month from this card until you stop it.</p>{back}</div>
          : status !== 'open' ? <div role="status" className={card}><p className="text-sm text-black">This payment link is no longer open. Start again from your page.</p>{back}</div>
          : (
            <div className={card}>
              <h2 className="font-display text-xl font-bold text-black">Card</h2>
              <div className="mt-4">
                {setup?.mode === 'fake' ? <TestCard link={token} total={total} />
                  : checking ? CHECKING
                  : setup?.provider === 'airwallex' && secret ? <AirwallexCard checkoutToken={secret} link={token} total={total} />
                  : <p role="alert" className="text-sm font-semibold text-red-700">Card payments are off right now. Nothing was charged. Try again later from your page.</p>}
              </div>
              <p className="mt-4 text-xs text-mid">The card is kept by our payment provider for the next months. AdRunners never sees or stores the card number.</p>
            </div>)}
      </div>
    </Page>
  )
}
