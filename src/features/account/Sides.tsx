import Link from 'next/link'
import { giftLine } from '@/features/pay/gift-words'
import { runDate } from '@/features/request/OpenRuns'
import { card, h2 } from '@/features/site/Page'
import { dollarsCents } from '@/lib/money'
import type { Account } from '@/server/account'

const link = 'inline-flex min-h-[44px] items-center font-semibold text-brand-dark underline underline-offset-2'
const WORD: Record<string, string> = { open: 'To pay', paid: 'Paid', void: 'Taken back, nothing to pay' }

/** The invoices we sent this person and their gift cards (0191). Nothing is drawn while there are none. */
export function AccountSides({ invoices, gifts }: { invoices: Account['invoices']; gifts: Account['gift_cards'] }) {
  return (<>
    {invoices.length > 0 && <section aria-labelledby="invoices"><h2 id="invoices" className={`${h2} mt-12 scroll-mt-24`}>Invoices</h2>
      <ul className={`${card} mt-4 divide-y divide-border text-sm`} data-testid="account-invoices">{invoices.map((i) => (
        <li key={i.number} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2"><span className="text-black"><strong>{i.number}</strong>: {dollarsCents(i.total_cents)}<span className="block text-mid">{i.status === 'open' ? `${dollarsCents(i.owed_cents)} to pay${i.due_on ? `, due ${runDate(i.due_on)}` : ''}${i.late ? ', overdue' : ''}` : WORD[i.status]}</span></span>
          <Link href={`/invoice/${i.token}`} className={link}>{i.status === 'open' ? `Pay ${i.number}` : `Open ${i.number}`}</Link></li>))}</ul></section>}
    {gifts.length > 0 && <section aria-labelledby="gift-cards"><h2 id="gift-cards" className={`${h2} mt-12 scroll-mt-24`}>Gift cards</h2>
      <ul className={`${card} mt-4 divide-y divide-border text-sm`} data-testid="account-gifts">{gifts.map((g) => (
        <li key={g.number} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2"><span className="min-w-0 text-black"><strong>{dollarsCents(g.status === 'waiting' ? g.amount_cents : g.balance_cents)}</strong>{g.code ? <span className="ml-2 break-words font-mono">{g.code}</span> : null}<span className="block text-mid">{g.mine ? giftLine(g) : `From ${g.buyer_name}. ${g.held ? 'On hold while its payment is looked at.' : g.balance_cents ? 'Use the code on the payment page of a slot.' : 'This card is used up.'}`}</span></span>
          {g.token && <Link href={`/gift-cards/${g.token}`} className={link}>Open {g.number}</Link>}</li>))}</ul></section>}
  </>)
}
