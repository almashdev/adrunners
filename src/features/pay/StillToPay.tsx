import { OwedList } from '@almash/kit/payments/OwedList'
import { runDate } from '@/features/request/run-date'
import { dollarsCents } from '@/lib/money'
import { setting, type SiteData } from '@/lib/site-types'
import { cardsOff } from '@/server/pay-core'
import { owedList, type Owed } from './owed-rows'
import { PayBalance } from './QuoteActions'

const look = {
  box: 'mb-8 rounded-2xl border border-amber-300 bg-amber-50 p-5 sm:p-6', head: 'flex flex-wrap items-baseline justify-between gap-2', title: 'font-display text-xl font-bold text-black', total: 'text-base text-black',
  list: 'mt-3 divide-y divide-amber-200', row: 'flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 last:pb-0', text: 'min-w-0 flex-1 basis-72 space-y-1 text-sm text-black', name: 'text-base font-semibold', due: 'font-semibold', overdue: 'font-semibold text-red-700', how: 'font-semibold',
  pay: 'inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand-dark px-6 font-semibold text-white transition-colors hover:bg-brand-deep sm:w-auto'
}
/** Still to pay (REQ-112), on the account and on a booked slot's own page. A quote is paid on its page, where the terms are signed. */
export function StillToPay({ owed, site }: { owed: readonly Owed[]; site: SiteData }) {
  const rows = owedList(owed, { cardsOff: cardsOff(), etransferEmail: setting(site, 'etransfer_email') })
  return <OwedList look={look} money={dollarsCents} day={runDate} rows={rows.map((r) => (r.kind === 'balance' ? r : { ...r, href: `/my-request/${r.token}#pay` }))}
    renderPay={(r) => <PayBalance token={r.token} label={`Pay ${dollarsCents(r.cents)}`} name={`Pay ${dollarsCents(r.cents)} for slot ${r.key}`} />} />
}
