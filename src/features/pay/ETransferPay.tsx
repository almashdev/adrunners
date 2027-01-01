import { eTransferSteps } from '@almash/kit/payments'
import { setting, writeTo } from '@/lib/site-types'
import { siteData } from '@/server/site'

// How to pay by Interac e-Transfer. Cards off (the card processor seam, kit payments/provider.ts): it stands in place of the card
// form. Cards on (`beside`): under the card form, and only when Settings has the e-Transfer email. It shows the e-Transfer email (Settings, etransfer_email), the request number as the message and the
// exact amount. Finance records it when it arrives and the slot is booked; the advertiser is emailed.
export async function ETransferPay({ reference, amountCents, what, beside = false }: { reference: string; amountCents: number; what: string; beside?: boolean }) {
  const site = await siteData()
  const s = eTransferSteps({ email: setting(site, 'etransfer_email'), reference, amountCents })
  if (beside && !s) return null
  const help = writeTo(setting(site, 'support_email'))
  return (
    <div className="space-y-3" data-testid="etransfer">
      {!beside && <p className="text-black"><strong>Card payments are paused for a short while.</strong> {what} by Interac e-Transfer instead.</p>}
      {s ? <ol className="list-decimal space-y-1 pl-5 text-sm text-black">{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>
        : <p className="text-sm text-black">Write to <a className="underline" href={help.href}>{help.text}</a> with {reference} and we will send you a way to pay. Nothing has been charged.</p>}
    </div>
  )
}
