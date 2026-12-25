import type { PageItem } from '@almash/kit/personal-page/model'
import { planAction, planLines, planMoney, planNotice, type PlanData, type PlanDo, type PlanLine, type PlanWords } from '@almash/kit/plans/model'
import type { PersonalPageMine } from '@almash/kit/personal-page/model'
import { bareAddress, type SiteData } from '@/lib/site-types'
import { calendarDay } from '@/lib/clock'

// Staff pages and plans (REQ-115, 0088): what the site, the portal and the app share. Pure code.

/** What app.door answers for a sales person's own page (staff_read:my_page and every page write). */
export interface MyPage { mine: PersonalPageMine; plan: PlanData; name: string; email: string; replaced?: string | null }
/** One person in the Admin list (admin_read:staff_pages). */
export interface StaffPageRow {
  id: string; name: string; active: boolean; sales: boolean; handle: string | null; live: boolean | null; taken_down: boolean; reason: string | null; domain: string | null; domain_live: boolean | null
  plan: string; source: 'card' | 'granted' | null; status: string | null; period_end: string | null; ending: boolean; note: string | null
}
export interface StaffPageSettings {
  on: boolean; grace_days: number; plans: Array<{ key: string; name: string; price_cents: number; limits: { items: number | null } }>
  page: { on: boolean; ref_days: number; reserved: string[]; blocked_words: string[] }
}
export interface StaffPagesData { settings: StaffPageSettings; mrr_cents: number; rows: StaffPageRow[] }

export const ITEMS_TITLE = 'Where I can put your ad'
/** The plan cards in this site's words. Only what the database enforces is on sale (0088). */
export const WORDS: PlanWords = {
  features: { own_domain: 'Your own web address', no_badge: 'No "Powered by" line' },
  limits: { items: (n) => (n === null ? 'As many areas and runs as you like' : `Up to ${n} areas and runs`) },
  free: ['Your page on the AdRunners address', 'Messages go straight to your leads']
}
export const CARDS_OFF = 'Card payments are off right now, so Pro cannot be bought today. Your free page works as it is.'

const DUE_OFF = 'Card payments are off right now. Your plan stays on for its days of grace, and you can pay here as soon as cards are back.'
/** What to say while cards are off: nothing when no card is needed, so an included plan reads as it always does. */
export const cardsNote = (plan: PlanData, cards: boolean): string | null => (cards || (plan.subscription && plan.subscription.status !== 'past_due') ? null : plan.subscription ? DUE_OFF : CARDS_OFF)

export interface PlanCard { key: string; name: string; blurb: string; price: string; period: string; mine: boolean; lines: PlanLine[]; action: PlanDo | null; button: string | null }
export interface PlanScreen { notice: { tone: 'info' | 'warn'; text: string } | null; cards_off: string | null; cards: PlanCard[]; receipts: Array<{ number: string; paid_at: string; price: string }> }
/** The plans as the phone app draws them: the same lines, actions and words as the cards on the site. Nothing that needs a card is offered while cards are off. */
export function planScreen(plan: PlanData, cards: boolean): PlanScreen {
  const d = cards ? plan : { ...plan, on: false }
  return {
    notice: planNotice(d), cards_off: cardsNote(plan, cards),
    cards: d.plans.filter((p) => p.active || p.key === d.current).map((p) => {
      const a = planAction(d, p), action = a === 'pay' && !cards ? null : a
      return { key: p.key, name: p.name, blurb: p.blurb, price: planMoney(p.price_cents, d.currency), period: p.price_cents ? `a ${p.period}` : 'always', mine: p.key === d.current, lines: planLines(p, d.plans, WORDS), action,
        button: action === 'choose' ? `Upgrade to ${p.name}` : action === 'pay' ? 'Pay with another card' : action === 'cancel' ? 'Go back to Free' : action === 'resume' ? `Keep ${p.name}` : null }
    }),
    receipts: d.receipts.map((r) => ({ number: r.number, paid_at: r.paid_at, price: planMoney(r.amount_cents, d.currency) }))
  }
}

const doors = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'home' : 'homes'}`
const slots = (n: number) => `${n} open ${n === 1 ? 'slot' : 'slots'}`
/** What a page may show now: every area, then each planned run that has an open slot. The ids are checked by app.page_items_ok. */
export function pageChoices(site: Pick<SiteData, 'areas'>, base = '', via = ''): PageItem[] {
  const q = (href: string) => (via ? `${href}${href.includes('?') ? '&' : '?'}via=${via}` : href)
  const runs = site.areas.flatMap((a) => a.runs.filter((r) => r.open_slots > 0).map((r) => ({ a, r }))).sort((x, y) => x.r.run_date.localeCompare(y.r.run_date))
  return [
    ...site.areas.map((a) => ({ id: `area:${a.slug}`, title: a.name, href: q(`${base}/areas/${a.slug}`), note: a.households ? doors(a.households) : null })),
    ...runs.map(({ a, r }) => ({ id: `run:${r.id}`, title: `${a.name}, ${calendarDay(r.run_date)}`, href: q(`${base}/request?area=${a.slug}&run=${r.id}`), note: slots(r.open_slots) }))
  ]
}
/** The cards of a page, in the order the person chose. A run that is over or full is left out. */
export function pageCards(site: Pick<SiteData, 'areas'>, ids: readonly string[], base = '', via = ''): PageItem[] {
  const all = new Map(pageChoices(site, base, via).map((c) => [c.id, c]))
  return ids.flatMap((id) => all.get(id) ?? [])
}

const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/
const INTERNAL = /\.(internal|local|localhost|lan|home|corp)$/
/** A host that could be somebody's own domain: a public name that is not this site's, or null. The site's own names, addresses in
 *  numbers, localhost and the container's names are never looked up, so no page can take their place. */
export function foreignHost(raw: string | null | undefined, ours: readonly string[]): string | null {
  const h = (raw ?? '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
  if (!HOST.test(h) || INTERNAL.test(h)) return null
  return ours.some((d) => d && (h === d || h.endsWith(`.${d}`))) ? null : h
}
/** Where a customer's DNS points: a DNS-only name of this site, beside the proxied main address. */
export const cnameTarget = (own: string | null): string => (own ? `sites.${bareAddress(own).replace(/[:/].*$/, '')}` : 'We show it here when our own web address is ready')

/** The title and description a page has in search and when it is shared. */
export function pageMetaOf(p: { name: string; headline: string | null; bio: string | null }): { title: string; description: string } {
  const title = p.headline && `${p.name}: ${p.headline}`.length <= 48 ? `${p.name}: ${p.headline}` : `${p.name}, door hanger ads`
  const base = `${p.headline && !title.includes(p.headline) ? `${p.headline.replace(/[.!?]?$/, '.')} ` : ''}${(p.bio ?? '').replace(/\s+/g, ' ').trim()}`.trim()
  const more = `Write to ${p.name} at AdRunners about door hanger printing and delivery: areas, run dates and prices.`
  const text = base.length >= 70 ? base : `${base ? `${base} ` : ''}${more}`
  return { title, description: text.length <= 158 ? text : `${text.slice(0, 155).replace(/\s+\S*$/, '')}...` }
}
