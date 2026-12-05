'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { payWithAirwallex } from '@almash/kit/payments/airwallex-browser'
import { settlePayment } from '@/server/actions/pay'

// The card form (REQ-064: cards run on Airwallex). The card details are typed into Airwallex's own secure form, never this
// site; the server then reads the payment again from Airwallex and books the slot.
export function AirwallexCard({ checkoutToken, link, total }: { checkoutToken: string; link: string; total: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  const token = useRef(checkoutToken)
  async function pay() {
    setBusy(true); setMsg('')
    const r = await payWithAirwallex(token.current, { brand: 'AdRunners', color: '#2B92D9' }).catch(() => ({ ok: false, error: 'The card form did not load. Check your connection and try again.' }))
    if (!r.ok) { setBusy(false); setMsg(r.error ?? 'The card was not accepted. Try another card.'); return }
    const done = await settlePayment(link)
    setBusy(false)
    if (done.ok) router.refresh(); else setMsg(done.message || 'The payment could not be confirmed.')
  }
  return (
    <div className="space-y-3" translate="no">
      <p className="text-sm text-mid" data-testid="airwallex-card">Your card details open in our payment provider's secure form when you press the button.</p>
      <p role="alert" className="text-sm font-semibold text-red-700" hidden={!msg}>{msg}</p>
      <button type="button" className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white hover:bg-brand-deep disabled:opacity-60" disabled={busy} onClick={() => void pay()}>{busy ? 'Paying' : `Pay ${total}`}</button>
    </div>
  )
}
