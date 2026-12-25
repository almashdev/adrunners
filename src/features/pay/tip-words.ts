import { dollarsCents } from '@/lib/money'

export interface TipOffer { min_cents: number; max_cents: number; to_sales: boolean; to_distributor: boolean; left_cents: number; options: Array<{ percent_bp: number; cents: number }> }
/** The words over the tip choices, the same on the site and in the app. */
export function tipWords(t: TipOffer): { title: string; body: string } {
  const who = t.to_sales && t.to_distributor ? 'your salesperson and the distributor who delivered your run share it' : t.to_sales ? 'your salesperson gets it' : 'the distributor who delivered your run gets it'
  return { title: t.left_cents > 0 ? 'Thank you for your tip' : 'Happy with your run? Leave a tip',
    body: `${t.left_cents > 0 ? `You left ${dollarsCents(t.left_cents)}. You can add to it. ` : 'It is your choice. '}All of it goes to people: ${who}. No tax is added.` }
}
