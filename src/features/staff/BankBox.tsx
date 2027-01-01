'use client'

import { useState } from 'react'
import { BankReceipts, type BankReceiptData } from '@almash/kit/payments/BankReceipts'
import { dollarsCents } from '@/lib/money'
import { act, type ActState } from '@/server/actions/staff'
import { StepUp } from './StepUp'
import { sbtn, sbtn2 } from './styles'
import { calendarDay, dayClock } from '@/lib/clock'

const LOOK = {
  box: 'text-sm text-black', bar: 'flex flex-wrap items-center justify-between gap-3 text-sm text-mid', list: 'mt-3 divide-y divide-border text-sm', row: 'space-y-2 py-3', title: 'font-semibold text-black', note: 'mt-1 break-words text-sm text-mid', warn: 'text-sm font-semibold text-amber-900',
  form: 'mt-2 flex flex-wrap items-end gap-3', field: 'mt-1 block min-h-[40px] w-72 max-w-full rounded-lg border border-mid/50 bg-white px-3 text-base text-black', main: sbtn, plain: sbtn2
}
/** hand: payments a person typed that may be this e-Transfer, so it is linked and not recorded twice. */
export interface BankData extends BankReceiptData { waiting: Array<BankReceiptData['waiting'][number] & { hand?: Array<{ payment: string; number: string; on: string }> }> }
/** The e-Transfers the bank told us about (0184): what waits for a person with the likely slot chosen, and the owner's switch. The screen is the kit's. */
export function BankBox({ data }: { data: BankData }) {
  const [said, setSaid] = useState<ActState>({ ok: true, message: '' }), [again, setAgain] = useState<FormData | null>(null)
  const run = (action: string) => async (f: FormData) => {
    f.set('_action', action)
    const r = await act(said, f)
    setSaid(r); setAgain(!r.ok && r.message.includes('Record it anyway') ? f : null)
  }
  const settle = run('bank_receipt_settle')
  const typed = data.waiting.flatMap((r) => (r.hand ?? []).map((h) => ({ r, h })))
  return (
    <>
      <BankReceipts data={data} money={dollarsCents} time={dayClock} settle={settle} setSwitch={run('bank_receipt_switch')} look={LOOK} />
      {typed.length > 0 && <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm text-black" data-testid="bank-typed">
        <p className="font-semibold">Recorded by hand already?</p>
        {typed.map(({ r, h }) => <form key={r.id + h.payment} action={settle} className="flex flex-wrap items-center gap-3"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="do" value="link" /><input type="hidden" name="payment" value={h.payment} />
          <span>{dollarsCents(r.amount_cents)}{r.sender ? ` from ${r.sender}` : ''} looks like the payment on {h.number} of {calendarDay(h.on)}.</span><button type="submit" className={sbtn2}>It is that payment</button></form>)}
      </div>}
      {said.message && <p role={said.ok ? 'status' : 'alert'} className={`mt-3 text-sm font-semibold ${said.ok ? 'text-emerald-800' : 'text-red-700'}`}>{said.message}</p>}
      {again && <form action={async () => { again.set('anyway', 'on'); await settle(again) }} className="mt-2"><button type="submit" className={sbtn2}>Record it anyway</button></form>}
      {said.stepUp && <StepUp />}
    </>
  )
}
