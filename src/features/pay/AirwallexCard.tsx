'use client'

import { useRouter } from 'next/navigation'
import { useAirwallexCard } from '@almash/kit/payments/airwallex-card'
import { cardFormTrouble, settlePayment } from '@/server/actions/pay'

// The card form (REQ-064: cards run on Airwallex). The card details are typed into Airwallex's own secure form, never this
// site; the server then reads the payment again from Airwallex and books the slot.
export function AirwallexCard({ checkoutToken, link, total }: { checkoutToken: string; link: string; total: string }) {
  const router = useRouter()
  // an old page or a card window that stays empty says so, with one button that loads the form again; staff hear of it once
  const card = useAirwallexCard({ token: checkoutToken, look: { brand: 'AdRunners', color: '#2B92D9', onTrouble: (what) => cardFormTrouble(link, what) },
    settle: () => settlePayment(link), onPaid: () => router.refresh(), pay: `Pay ${total}` })
  return (
    <div className="space-y-3" translate="no">
      <p className="text-sm text-mid" data-testid="airwallex-card">Your card details open in our payment provider's secure form when you press the button.</p>
      <p role="alert" className="text-sm font-semibold text-red-700" hidden={!card.message}>{card.message}</p>
      <button type="button" className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60" disabled={card.busy} onClick={card.press}>{card.label}</button>
    </div>
  )
}
