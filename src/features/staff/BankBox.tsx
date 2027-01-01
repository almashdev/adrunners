'use client'

import { useState } from 'react'
import { BankReceipts, type BankReceiptData } from '@almash/kit/payments/BankReceipts'
import { dollarsCents } from '@/lib/money'
import { act, type ActState } from '@/server/actions/staff'
import { StepUp } from './StepUp'
import { sbtn, sbtn2 } from './styles'
import { dayClock } from '@/lib/clock'

const LOOK = {
  box: 'text-sm text-black', bar: 'flex flex-wrap items-center justify-between gap-3 text-sm text-mid', list: 'mt-3 divide-y divide-border text-sm', row: 'space-y-2 py-3', title: 'font-semibold text-black', note: 'mt-1 break-words text-sm text-mid', warn: 'text-sm font-semibold text-amber-900',
  form: 'mt-2 flex flex-wrap items-end gap-3', field: 'mt-1 block min-h-[40px] w-72 max-w-full rounded-lg border border-mid/50 bg-white px-3 text-base text-black', main: sbtn, plain: sbtn2
}
/** The e-Transfers the bank told us about (0184): what waits for a person with the likely slot chosen, and the owner's switch. The screen is the kit's. */
export function BankBox({ data }: { data: BankReceiptData }) {
  const [said, setSaid] = useState<ActState>({ ok: true, message: '' })
  const run = (action: string) => async (f: FormData) => { f.set('_action', action); setSaid(await act(said, f)) }
  return (
    <>
      <BankReceipts data={data} money={dollarsCents} time={dayClock} settle={run('bank_receipt_settle')} setSwitch={run('bank_receipt_switch')} look={LOOK} />
      {said.message && <p role={said.ok ? 'status' : 'alert'} className={`mt-3 text-sm font-semibold ${said.ok ? 'text-emerald-800' : 'text-red-700'}`}>{said.message}</p>}
      {said.stepUp && <StepUp />}
    </>
  )
}
