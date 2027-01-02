import { isoDay } from '@almash/kit/time'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BuyGift, CheckGift } from '@/features/pay/SideForms'
import { card, h2, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { dollarsCents } from '@/lib/money'
import { giftState } from '@/server/invoice'
import { siteData } from '@/server/site'

export const dynamic = 'force-dynamic'
const words = { title: 'Gift Cards for Flyer and Door Hanger Ads', description: 'Give a local business a start with an AdRunners gift card. It pays for a flyer or door hanger slot, in full or in part, and it does not expire.', path: '/gift-cards' }
export async function generateMetadata(): Promise<Metadata> { return meta({ ...words, noindex: (await giftState()) !== 'on' }) }

const HOW: Array<[string, string]> = [['Pick an amount', 'Pay by card or Interac e-Transfer. The card works as soon as your money is in.'], ['Send it or keep it', 'We email the code to you, or to the person you choose on the day you choose.'], ['Use it on a slot', 'Type the code on the payment page of a slot. It pays all of it or a part, and the rest stays on the card.']]

// Gift cards (0191). Off until the owner turns on gift_cards_on: then this page answers 404, except while a sold card still has money on it.
export default async function GiftCards() {
  const [state, site] = await Promise.all([giftState(), siteData()])
  if (state === 'off') notFound()
  const min = Number(site.settings.gift_min_cents) || 2500, max = Number(site.settings.gift_max_cents) || 100000
  const amounts = [50, 100, 250, 500, 1000].filter((a) => a * 100 >= min && a * 100 <= max).slice(0, 3), day = isoDay(new Date().toISOString())
  return (
    <Page tag="Gift cards" title={state === 'on' ? 'Give a business its first campaign' : 'Your gift card'} trail={[['Home', '/'], ['Gift cards']]} path="/gift-cards"
      lead={state === 'on' ? 'An AdRunners gift card pays for a flyer or door hanger slot. It does not expire.' : 'Use it on the payment page of a slot, or see what is left on it here.'}>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]">
        {state === 'on' && <section className={card} aria-labelledby="buy-h"><h2 id="buy-h" className={`${h2} mb-4`}>Buy a gift card</h2>
          <BuyGift amounts={amounts} first={amounts[Math.min(1, amounts.length - 1)] ?? 0} min={dollarsCents(min)} max={dollarsCents(max)} today={day} last={`${Number(day.slice(0, 4)) + 1}${day.slice(4).replace('02-29', '02-28')}`} /></section>}
        <div className="space-y-6">
          <section id="balance" className={`${card} scroll-mt-24`} aria-labelledby="balance-h"><h2 id="balance-h" className="mb-4 font-display text-xl font-bold text-black">What is left on a card</h2><CheckGift /></section>
          <section className={card} aria-labelledby="how-h"><h2 id="how-h" className="font-display text-xl font-bold text-black">How it works</h2>
            <ol className="mt-3 space-y-3 text-sm">{HOW.slice(state === 'on' ? 0 : 2).map(([t, d]) => <li key={t}><p className="font-semibold text-black">{t}</p><p className="text-mid">{d}</p></li>)}</ol>
            <p className="mt-4 text-sm"><Link href="/request" className="font-semibold text-brand-dark underline underline-offset-2">Request a slot</Link></p></section>
        </div>
      </div>
    </Page>
  )
}
