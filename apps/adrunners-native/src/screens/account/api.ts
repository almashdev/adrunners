// REQ-094 account area: typed calls on top of the shared client (`get` and `post` from ../../api). Pure TypeScript (no React
// Native import), so it runs under node --test. Server routes: src/features/mobile/routes-account.ts on the site.
import { seg, type Answer } from '@almash/kit/native-app/api-core';

/** Delivery proof of one booking (server: DeliveryProofData in src/features/routes/model.ts); null while nothing is confirmed. */
/** My own records, by kind (0216). */
export interface Found { key: string; label: string; rows: Array<{ title: string; sub: string; href: string }> }
export interface Delivery { number: string; area: string | null; doors: number; other_doors: number; first_on: string; last_on: string; photo_count: number;
  hoods: Array<{ hood: string; doors: number; first_on: string; last_on: string }>; photos: Array<{ id: string; hood: string; on: string }>; points: Array<[number, number]> }
export interface Client { get: <T>(path: string) => Promise<Answer<T>>; post: <T>(path: string, body: unknown) => Promise<Answer<T>> }
type Msg = { message: string };

export interface AuthOptions { open: boolean; password: boolean; link: boolean; google: boolean; almash?: boolean }
export interface AccountFile { id: string; label: string | null; content_type: string; bytes: number; created_at: string }
export interface AccountBooking { id: string; number: string; status: string; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null;
  estimate_cents: number | null; artwork_status: string; own_prints: boolean; token: string; files: AccountFile[]; quote_cents: number | null; tax_cents: number | null; total_cents: number | null;
  quote_expires_at: string | null; paid_at: string | null; proof_status: string; campaign: string | null; balance_cents: number; money?: string | null }
/** One open amount (REQ-112), in the server's words. `how` stands in place of the Pay button. */
export interface Owed { key: string; token: string; kind: 'quote' | 'rest' | 'balance'; title: string; note?: string; cents: number; dueOn: string | null; overdue: boolean; how: string | null }
export interface AccountView { invoices?: Array<{ number: string; token: string; status: 'open' | 'paid' | 'void'; total_cents: number; owed_cents: number; due_on: string | null; late: boolean }>;
  gift_cards?: Array<{ number: string; status: string; line: string; amount_cents: number; balance_cents: number; mine: boolean; token: string | null; code: string | null; buyer_name: string }>; owed?: Owed[]; id: string; email: string; name: string | null; business_name: string | null; phone: string | null; bookings: AccountBooking[];
  notices: Array<{ code: string; at: string; number: string | null; title: string }>; saved_card: { brand: string | null; last4: string | null } | null;
  documents: Array<{ id: string; kind: string; subject: string; created_at: string }>; promos: Array<{ code: string; label: string; ends_at: string | null }>; reward_lines?: string[]; max_mb: number; support_email: string }

export interface RunOpt { id: string; run_date: string; capacity: number; open_slots: number; taken: string[] }
export interface RateCard { print_base: Record<string, number>; color_mult: Record<string, number>; sides_mult: Record<string, number>; paper_add: Record<string, number>;
  freq_mult: Record<string, number>; area_mult: Record<string, number>; qty_min: number; qty_max: number; qty_step: number; dist_base: number; bundle_discount: number }
export interface RequestOptions { areas: Array<{ slug: string; name: string; runs: RunOpt[]; near?: string[] }>; slot_types: Array<{ id: string; name: string }>; industries: Array<{ id: string; name: string }>;
  card: RateCard; kinds?: Array<{ code: string; label: string; detail: string; open: boolean }>; waitlist?: boolean; bundle_tiers: Array<[number, number]>; months_max: number; reply_promise: string; estimate_note: string; support_email: string; phone: string }
export interface EstimateConfig { tab: 'Printing' | 'Distribution' | 'Bundle Both'; size?: string; color?: string; sides?: string; paper?: string; printQuantity?: number; areas?: string[]; distQuantity?: number; frequency?: string }
export interface Estimate { printPrice: number; distPrice: number; bundleDiscount: number; total: number; nudge?: { text: string; button: string; addQty: number } | null }

export interface TipOffer { title: string; body: string; options: Array<{ percent_bp: number; cents: number }> }
/** An e-Transfer they told us about: the words to show, and whether we are still looking for it. */
export interface Told { waiting: boolean; message: string }
export interface MyRequest { money?: string | null; owed?: Owed[]; stop?: { text: string; ask: boolean } | null; credit_cents?: number; price_changes?: Array<{ at: string; reason: string | null; from_cents: number; to_cents: number }>; told: Told | null; tip?: TipOffer | null; id: string; number: string; status: string; created_at: string; area: string | null; run_date: string | null; slot_type: string; quantity: number | null; estimate_cents: number | null;
  artwork_status: string; own_prints: boolean; quote_open: boolean; quote_cents: number | null; tax_cents: number | null; total_cents: number | null; quote_note: string | null; quote_expires_at: string | null; paid_at: string | null;
  proof_status: string; proof_note: string | null; terms_version: string; refunded_cents: number; artwork_due: string | null; notices: Array<{ at: string; title: string }>;
  base_cents: number | null; bundle_cents: number; late_cents: number; promo_cents: number; reward_cents: number; promo_code: string | null; promo_problem: string | null; paid_cents: number; balance_cents: number;
  campaign: { number: string; slots: Array<{ number: string; status: string; money?: string | null; area: string | null; run_date: string | null; token: string }> } | null;
  call_at?: string | null; can_call?: boolean; can_report?: boolean; problems?: Problem[]; problem_kinds?: Array<{ id: string; label: string; help: string }>; info_ask?: string | null; offer?: { old_run_date: string; new_run_date: string; note: string | null; until: string } | null;
  changes: Array<{ id: string; what: string; run_date: string | null; status: string; answer: string | null; refund_cents: number | null; new_number: string | null; new_token: string | null; created_at: string }>;
  cancel_refund_cents: number | null; terms_signed: boolean; saved_card: { brand: string | null; last4: string | null } | null; runs: Array<{ id: string; run_date: string }>;
  terms: Array<{ t: string; text: string }>; reply_promise: string; estimate_note: string; support_email: string }
/** A problem the advertiser reported on a booked slot, with our answer once it is settled. */
export interface Problem { id: string; what: string; body: string | null; status: 'open' | 'resolved'; /** where it stands, in our words */ state?: string; answer: string | null; created_at: string; updates?: Array<{ at: string; text: string }> }
export interface AirwallexCard { env: 'prod' | 'demo'; intent: string; secret: string; currency: string; save: boolean; customer: string | null }
export interface PayView { side?: 'invoice' | 'gift'; name?: string; gifts?: boolean; extra?: boolean; paid_up?: boolean; plan?: boolean; own_prints?: boolean; title?: string; tip?: boolean; paid_before_cents?: number; number: string; token: string; status: string; area: string | null; run_date: string | null; slot_type?: string; quantity?: number | null; quote_cents?: number; tax_cents?: number; total_cents: number;
  mode: 'paid' | 'held' | 'closed' | 'card' | 'etransfer' | 'unavailable'; card: AirwallexCard | null; etransfer: { steps: string[] | null; email: string; reference: string } | null; tell: boolean; told: Told | null }
/** An invoice to anyone and a gift card (0198). `line` and `what` are the server's words. */
export interface InvoiceView { number: string; token: string; status: 'open' | 'paid' | 'void'; bill_to: string; note: string | null; subtotal_cents: number; tax_cents: number; tax_rate_bp: number; total_cents: number; paid_cents: number; owed_cents: number; due_on: string | null; sent_at: string | null; hst_number: string | null; told: Told | null; lines: Array<{ label: string; quantity: number; unit_cents: number; cents: number }> }
export interface GiftShop { on: boolean; amounts: number[]; min_cents: number; max_cents: number }
export interface GiftView { number: string; token: string; status: 'waiting' | 'active' | 'closed'; line: string; amount_cents: number; balance_cents: number; owed_cents: number; to_name: string | null; to_email: string | null; message: string | null; code: string | null; told: Told | null; moves: Array<{ at: string; what: string; cents: number }> }
export interface ReviewView { number: string; area: string | null; run_date: string | null; delivered: boolean; rating: number | null; body: string | null; public_url: string | null }
export interface NotifyView { profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number };
  topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: Array<'email' | 'push' | 'text'>; on: Record<string, boolean> }> }
export interface LeadAnswer { number: string | null; token: string | null }

export function accountApi(c: Client) {
  const t = (token: string) => seg(token);
  return {
    authOptions: () => c.get<AuthOptions>('/auth/options'),
    signUp: (name: string, email: string) => c.post<Msg>('/auth/sign-up', { name, email, website: '' }),
    emailLink: (email: string) => c.post<Msg>('/auth/email-link', { email, website: '' }),
    reset: (email: string) => c.post<Msg>('/auth/reset', { email, website: '' }),
    confirm: (token: string, kind: string, platform: 'ios' | 'android', device: string) => c.post<{ token: string; reset: string | null }>('/auth/confirm', { t: token, k: kind, platform, device }),
    almash: (code: string, verifier: string, platform: 'ios' | 'android', device: string) => c.post<{ token: string }>('/auth/almash', { code, verifier, platform, device }),
    account: () => c.get<AccountView>('/account'),
    search: (q: string) => c.get<{ groups: Found[] }>(`/account/search?q=${encodeURIComponent(q)}`),
    saveProfile: (p: { name: string; business_name: string; phone: string }) => c.post<Msg>('/account/profile', p),
    saveExtras: (b: { postal_code: string; birth_month: string; birth_day: string }) => c.post<Msg>('/account/extras', b),
    forgetCard: () => c.post<Record<string, never>>('/account/card/forget', {}),
    deleteAccount: (confirm: string) => c.post<Record<string, never>>('/account/delete', { confirm }),
    newPassword: (password: string, reset: string, platform: 'ios' | 'android', device: string) => c.post<{ token: string }>('/account/password', { password, reset, platform, device }),
    postalPlace: (area: string) => c.get<{ place: string | null }>(`/address?postal=${seg(area)}`),
    places: (kind: 'city' | 'hood', typed: string) => c.get<{ rows: Array<{ name: string; label: string }> }>(`/address?${kind}=${encodeURIComponent(typed.slice(0, 60))}`),
    requestOptions: () => c.get<RequestOptions>('/request/options'),
    estimate: (config: EstimateConfig) => c.post<Estimate>('/request/estimate', { config }),
    draft: (b: { email: string; name?: string; area?: string; run_id?: string; promo?: string }) => c.post<Record<string, never>>('/request/draft', { ...b, website: '' }),
    lead: (b: Record<string, unknown>) => c.post<LeadAnswer>('/forms/lead', { ...b, website: '' }),
    leadTyped: (b: Record<string, unknown>) => c.post<Record<string, never>>('/forms/typed', b),
    myRequest: (token: string) => c.get<MyRequest>(`/my-request/${t(token)}`),
    delivery: (token: string) => c.get<Delivery | null>(`/my-request/${t(token)}/delivery`),
    startPay: (token: string, b: { signer: string; consent: boolean; saved: boolean; keep_card: boolean }) => c.post<{ message: string; link: string | null }>(`/my-request/${t(token)}/pay`, b),
    payBalance: (token: string) => c.post<Msg & { link: string | null }>(`/my-request/${t(token)}/balance`, {}),
    startTip: (token: string, b: { pick?: string; amount?: string }) => c.post<{ link: string }>(`/my-request/${t(token)}/tip`, b),
    promo: (token: string, code: string, remove: boolean) => c.post<Msg>(`/my-request/${t(token)}/promo`, { code, remove }),
    change: (token: string, b: { kind: string; run_id: string | null; note: string }) => c.post<Msg>(`/my-request/${t(token)}/change`, b),
    problem: (token: string, kind: string, body: string) => c.post<Msg>(`/my-request/${t(token)}/problem`, { kind, body }),
    answer: (token: string, answer: string) => c.post<Msg>(`/my-request/${t(token)}/answer`, { answer }),
    offer: (token: string, accept: boolean) => c.post<Msg>(`/my-request/${t(token)}/offer`, { accept }),
    proof: (token: string, approve: boolean, note: string) => c.post<Msg>(`/my-request/${t(token)}/proof`, { approve, note }),
    payView: (link: string) => c.get<PayView>(`/pay/${t(link)}`),
    settle: (link: string) => c.post<Msg>(`/pay/${t(link)}/settle`, {}),
    transferSent: (link: string, amount: string, bank_reference: string) => c.post<Msg>(`/pay/${t(link)}/transfer`, { amount, bank_reference }),
    useGift: (link: string, code: string) => c.post<{ go: string }>(`/pay/${t(link)}/gift`, { code }),
    invoice: (token: string) => c.get<InvoiceView>(`/invoice/${t(token)}`),
    giftShop: () => c.get<GiftShop>('/gift-cards'),
    buyGift: (b: Record<string, string>) => c.post<{ link: string }>('/gift-cards', { ...b, website: '' }),
    giftBalance: (code: string) => c.post<Msg>('/gift-cards/balance', { code }),
    gift: (token: string) => c.get<GiftView>(`/gift-cards/${t(token)}`),
    paySide: (kind: 'invoice' | 'gift-cards', token: string) => c.post<Msg & { link: string | null }>(`/${kind}/${t(token)}/pay`, {}),
    review: (token: string) => c.get<ReviewView>(`/review/${t(token)}`),
    sendReview: (token: string, rating: number, body: string) => c.post<Msg & { public_url: string | null }>(`/review/${t(token)}`, { rating, body }),
    tokenChoices: (token: string) => c.get<NotifyView>(`/notifications/${t(token)}`),
    saveTokenChoices: (token: string, b: Record<string, boolean | string>) => c.post<Msg>(`/notifications/${t(token)}`, b),
    unsubscribe: (e: string, s: string) => c.post<Msg>('/unsubscribe', { e, s })
  };
}
export type AccountApi = ReturnType<typeof accountApi>;
