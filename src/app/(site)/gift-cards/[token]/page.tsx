import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GIFT_MOVE, giftLine } from '@/features/pay/gift-words'
import { PaySide } from '@/features/pay/SideForms'
import { transferWords } from '@/features/pay/transfer-words'
import { card, Page } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { giftBy } from '@/server/invoice'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your AdRunners Gift Card', description: 'The gift card you bought from AdRunners: its code, what is left on it, who it went to and every slot it paid for.', path: '/gift-cards', noindex: true })

// The buyer's page of one gift card. It works after the sale of cards is turned off too.
export default async function GiftCardPage({ params }: { params: Promise<{ token: string }> }) {
  const g = await giftBy((await params).token)
  if (!g) notFound()
  const told = transferWords(g.etransfer)
  return (
    <Page tag="Gift card" title={`Gift card ${g.number}`} trail={[['Home', '/'], ['Gift card']]} path="/gift-cards" art={false} lead={giftLine(g)}>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {g.status === 'waiting' ? (
          <section className={card} aria-labelledby="pay-h"><h2 id="pay-h" className="font-display text-xl font-bold text-black">{dollarsCents(g.owed_cents)} to pay</h2>
            {told && <p role="status" data-testid="transfer-told" className="mt-2 text-sm font-semibold text-black">{told.message}</p>}
            {!told?.waiting && <div className="mt-4"><PaySide kind="gift" token={g.token} label={`Pay ${dollarsCents(g.owed_cents)}`} /></div>}</section>
        ) : (
          <section className="rounded-2xl bg-black p-6 text-white sm:p-8" data-testid="gift-card" aria-label="The card">
            <p className="text-sm text-white/70">AdRunners gift card</p>
            <p className="mt-1 font-display text-4xl font-extrabold">{dollarsCents(g.balance_cents)}</p>
            {g.balance_cents !== g.amount_cents && g.status === 'active' && <p className="text-sm text-white/70">left of {dollarsCents(g.amount_cents)}</p>}
            {g.code && <p className="mt-6 break-words font-mono text-lg tracking-wider sm:text-xl" data-testid="gift-code">{g.code}</p>}
          </section>)}
        <div className="space-y-6">
          {(g.to_name || g.message) && <section className={card} aria-labelledby="to-h"><h2 id="to-h" className="font-display text-xl font-bold text-black">For {g.to_name ?? g.to_email}</h2>
            {g.message && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-black">{g.message}</p>}</section>}
          {g.status === 'active' && <section className={card} aria-labelledby="use-h"><h2 id="use-h" className="font-display text-xl font-bold text-black">How to use it</h2><p className="mt-2 text-sm text-black">Type the code on the payment page of a slot. It pays all of it or a part, and the rest stays on the card. It does not expire.</p>
            <p className="mt-3 text-sm"><Link href="/request" className="font-semibold text-brand-dark underline underline-offset-2">Request a slot</Link></p></section>}
          {g.moves.length > 0 && <section className={card} aria-labelledby="moves-h"><h2 id="moves-h" className="font-display text-xl font-bold text-black">What happened</h2>
            <ul className="mt-2 divide-y divide-border text-sm">{g.moves.map((m) => <li key={m.at + m.kind} className="flex justify-between gap-4 py-2"><span className="text-black">{GIFT_MOVE[m.kind]}<span className="block text-mid">{calendarDay(m.at)}</span></span><span className="font-medium text-black">{dollarsCents(m.cents)}</span></li>)}</ul></section>}
        </div>
      </div>
    </Page>
  )
}
