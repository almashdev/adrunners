// Pure helpers for the staff operations screens (tested in ops.test.ts). Words and rules copy the site's staff pages.

/** The value of ?name= in a site path such as /staff/bookings?status=booked, or ''. */
export function pathQuery(path: string, name: string): string {
  const q = path.split('?')[1]?.split('#')[0] ?? '';
  for (const part of q.split('&')) { const [k, v] = part.split('='); if (k === name) { try { return decodeURIComponent(v ?? ''); } catch { return ''; } } }
  return '';
}
/** "$1,234.56" as the site's dollarsCents writes it (src/lib/money.ts). */
export const dollarsCents = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const centsToDollars = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
export const fileSize = (n: number): string => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
export const opts = (o: Record<string, string>): Array<{ value: string; label: string }> => Object.entries(o).map(([value, label]) => ({ value, label }));

export const PARTNER_KINDS: Record<string, string> = { print_shop: 'Print shop', agency: 'Marketing agency', association: 'Business association or BIA', business: 'Local business', other: 'Other' };
export const PAYOUT_METHOD: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', other: 'Another way' };
export const BOOKING_STATUSES = ['requested', 'quoted', 'booked', 'artwork_ok', 'printed', 'delivered', 'cancelled'];
export const MOVE_LABEL: Record<string, string> = { requested: 'Back to requested', quoted: 'Mark as quoted', booked: 'Book the slot', artwork_ok: 'Approve artwork', printed: 'Mark as printed', delivered: 'Mark as delivered', cancelled: 'Cancel' };
export const RUN_MOVE: Record<string, string> = { planned: 'Put it back', printing: 'Send to print', out: 'Out for delivery', done: 'Mark as done' };
export const PROOF_WORD: Record<string, string> = { none: 'Not sent', sent: 'Sent, waiting for the advertiser', approved: 'Approved by the advertiser', changes: 'Changes asked' };
export const PAY_WORD: Record<string, string> = { succeeded: 'Paid', failed: 'Did not go through', pending: 'Waiting for the bank', authorized: 'Authorized', canceled: 'Taken back', released: 'Released' };
export const FEE_WORD: Record<string, string> = { accruing: 'earned once the slot runs and is paid', pending_approval: 'waiting for approval', approved: 'approved', paid: 'paid', reversed: 'not due', void: 'not due' };
export const METHODS: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', cash: 'Cash', bank: 'Bank transfer', other: 'Another way' };
export const FEE_STATE: Record<string, string> = { accruing: 'Accruing', pending_approval: 'To approve', approved: 'Approved', paid: 'Paid', reversed: 'Not due', void: 'Not due' };
export const DROP_WORD: Record<string, string> = { recorded: 'To confirm', confirmed: 'Confirmed', paid: 'Paid', void: 'Void' };
export const AWX: Record<string, string> = { pending: 'Airwallex: approved, sends within minutes', held: 'Airwallex: held', sending: 'Airwallex: sending', sent: 'Airwallex: sent', failed: 'Airwallex: failed, pay it by hand or send again', canceled: 'Airwallex: cancelled', reversed: 'Airwallex: returned by the bank' };
export const awxWord = (a: { status: string; tried?: boolean; stopped?: boolean }): string => a.tried ? 'Airwallex: tried, no answer yet' : a.stopped ? 'Airwallex: the transfer was not approved' : AWX[a.status] ?? `Airwallex: ${a.status}`;
export const AWX_TRIED = 'Airwallex may already hold this payout, so it is not paid by hand. Send it through Airwallex again: the first try is looked up before anything is sent. Or an Admin looks in Airwallex, then cancels it here.';
export const AWX_RETRY = 'Airwallex did not answer the last try, so it may already hold this payout. The site looks that try up and tries again within the hour. Do not pay it by hand.';
export const AWX_STOPPED = 'This transfer was not approved in Airwallex. Approve it there, or cancel it there and then an Admin cancels the payout here.';
export const KIND_FEE: Record<string, string> = { late_booking: 'Late-booking fee', cancellation: 'Kept on a cancellation' };
export const EV_WORD: Record<string, string> = { terms: 'Signed terms', quote: 'Quote showing the fee', request: 'The change request', payment: 'Payment', proof: 'Approved proof', artwork: 'Artwork', note: 'Note' };
export const EV_STATE: Record<string, string> = { ok: 'approved', blocked: 'missing', override: 'cancelled' };
export const APPROVAL_WORD: Record<string, string> = { waiting: 'Waiting for an Admin', approved: 'Approved, sending', declined: 'Declined', done: 'Refunded', failed: 'The provider refused it' };
export const RATE_KIND: Record<string, string> = { print_base: 'Print, dollars per piece', color_mult: 'Colour multiplier', sides_mult: 'Sides multiplier', paper_add: 'Paper, dollars added per piece', qty_break: 'Quantity break multiplier', freq_mult: 'Frequency multiplier' };
export const partnerStatus = (s: string): string => (s === 'active' ? 'approved' : s === 'pending' ? 'new' : s);

/** The setting's type, as the site's form sends it with setting_set. */
export const settingKind = (v: unknown): 'string' | 'number' | 'boolean' | 'list' | 'object' =>
  typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'number' : Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number') ? 'list' : v !== null && typeof v === 'object' ? 'object' : 'string';
/** A setting as the text in its field. A list of numbers is shown with commas, any other list or group of values as JSON, as on the site. */
export const settingText = (v: unknown): string => (settingKind(v) === 'list' ? (v as number[]).join(', ') : settingKind(v) === 'object' ? JSON.stringify(v) : String(v ?? ''));
/** The advertiser rows' title, as the site picks it. */
export const advertiserName = (a: { business_name: string | null; contact_name: string | null; email: string | null }): string => a.business_name ?? a.contact_name ?? a.email ?? 'Closed account';
/** Blocking details first (the site's sort on /staff/data-checks). */
export function blockingFirst<T extends { issues: Array<{ severity: string }> }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.issues.some((c) => c.severity === 'blocking')) - Number(a.issues.some((c) => c.severity === 'blocking')));
}
/** The accepted area map types and size (the server reads the real type from the bytes). */
export const MAP_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
export const MAP_MAX = 15 * 1024 * 1024;
export function mapProblem(type: string, size: number | undefined): string | null {
  if (!MAP_TYPES.includes(type)) return 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.';
  if (size !== undefined && size > MAP_MAX) return 'The file is larger than 15 MB.';
  return null;
}
/** A delivery photo: a picture, up to 15 MB. */
export function photoProblem(type: string, size: number | undefined): string | null {
  if (!type.startsWith('image/')) return 'That is not a photo. Pick a picture.';
  if (size !== undefined && size > MAP_MAX) return 'The photo is larger than 15 MB.';
  return null;
}
/** A file name safe to save on the phone. */
export const safeName = (n: string): string => n.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80) || 'file';

/** The titles of the updates an advertiser received (copy of NOTICE_TITLE in src/emails/catalogue.ts; ops.test.ts fails when they drift). */
export const NOTICE_TITLE: Record<string, string> = {
  advertiser_quote_ready: 'Your quote is ready', advertiser_quote_reminder: 'Your quote is still open', advertiser_quote_expired: 'Your quote expired',
  advertiser_quote_unfinished: 'Finish booking your slot', advertiser_request_needs_info: 'We have a question', advertiser_request_declined: 'Request declined', advertiser_quote_withdrawn: 'Quote withdrawn', advertiser_run_soon: 'Your run is almost here',
  advertiser_problem_received: 'We have your report', advertiser_problem_settled: 'Our answer to your report', advertiser_problem_update: 'An update on a problem', advertiser_step_corrected: 'A step put right', account_joined: 'Your accounts are joined',
  advertiser_change_proposed: 'A new run date to answer', advertiser_change_proposal_expired: 'Your slot keeps its date',
  advertiser_booking_confirmed: 'Paid and booked', advertiser_payment_failed: 'A payment did not go through', advertiser_refund_issued: 'Refund sent',
  advertiser_booking_cancelled_by_us: 'Request cancelled', advertiser_proof_ready: 'Your proof is ready to check', advertiser_artwork_reminder: 'Artwork needed',
  advertiser_run_started: 'Your run is out', advertiser_run_done: 'Delivered',
  advertiser_payment_received: 'Payment received', advertiser_price_changed: 'Your price changed', advertiser_payment_review: 'Payment being checked', advertiser_etransfer_not_found: 'e-Transfer did not work', advertiser_payment_corrected: 'Payment corrected', advertiser_tip_received: 'Thank you for your tip', advertiser_balance_overdue: 'Balance still owed', advertiser_terms_signed: 'Signed terms filed',
  advertiser_change_request_received: 'Your request is with our team', advertiser_change_request_approved: 'Change confirmed', advertiser_change_request_declined: 'Change not possible', advertiser_change_run_moved: 'New run date',
  advertiser_extension_approved: 'Extra run ready to book', advertiser_cancellation_confirmed: 'Cancelled at your request', advertiser_game_code: 'Your discount code',
  advertiser_game_code_reminder: 'Your code ends in 3 days', advertiser_promo_last_day: 'Last day for your code', advertiser_birthday_credit: 'Your birthday credit',
  advertiser_landing_live: 'Your campaign page is live', advertiser_landing_changes: 'Your campaign page needs a change', advertiser_landing_enquiry: 'New enquiry from your page',
  advertiser_results_first: 'Your first results', advertiser_results_second: 'Your results after three weeks'
};

export const ROLE_WORD: Record<string, string> = { admin: 'Admin', sales: 'Sales', ops: 'Operations', finance: 'Finance' };

/** One run of the calendar (read 'runs_plan'; fill, fill_word and open_proofs are added by src/features/mobile/staff-view.ts). */
export interface PlanRun { id: string; area_id: string; area: string; run_date: string; status: string; capacity: number; booked: number; asked: number; fill: string; fill_word: string; open_proofs: number; print: { status: string; late: boolean } | null }
export const RUN_SHOW: ReadonlyArray<readonly [string, string]> = [['', 'All runs'], ['open', 'With open slots'], ['full', 'Full'], ['proofs', 'Proofs to finish'], ['print', 'At the printer']];
/** The site's run filters (src/features/staff/runs-view.ts filterRuns). */
export const runShown = (r: PlanRun, show: string): boolean => (show === 'open' ? r.status === 'planned' && r.booked < r.capacity : show === 'full' ? r.status === 'planned' && r.booked >= r.capacity
  : show === 'proofs' ? r.open_proofs > 0 : show === 'print' ? !!r.print && ['sent', 'accepted', 'printed', 'shipped'].includes(r.print.status) : true);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (ym: string): string => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`;
export function addMonths(ym: string, n: number): string {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export const PROOF_SHORT: Record<string, string> = { none: 'Proof not sent', sent: 'Waiting for their approval', approved: 'Proof approved', changes: 'Changes asked' };
