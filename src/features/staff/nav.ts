// The staff menu, one list for the site's staff layout and the native app (GET /api/m/v1/staff/me). Pure code. The pages a
// person sees depend on the role; the database enforces it (app.door). A new page needs a line here with its `group`
// (tests/unit/staff-nav.test.ts walks src/app/staff and fails when one is missing).
export const GROUPS = [
  { id: 'today', label: 'Today' }, { id: 'sales', label: 'Sales' }, { id: 'runs', label: 'Runs' }, { id: 'money', label: 'Money' },
  { id: 'growth', label: 'Growth' }, { id: 'records', label: 'Records' }, { id: 'settings', label: 'Settings' }
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];
/** `more`: other words a person may type in the search box to find the page. */
export interface NavItem { href: string; label: string; group: GroupId; more?: string; admin?: boolean; money?: boolean; sales?: boolean; roles?: string[] }

export const NAV: readonly NavItem[] = [
  { href: '/staff', label: 'Overview', group: 'today', more: 'home next' }, { href: '/staff/todos', label: 'To do', group: 'today', more: 'tasks' }, { href: '/staff/agents', label: 'Agents', group: 'today', more: 'assistant ask' }, { href: '/staff/inbox', label: 'Inbox', group: 'today', more: 'messages email mail conversations' },
  { href: '/staff/unanswered', label: 'Unanswered', group: 'today', more: 'waiting reply', roles: ['admin', 'sales', 'ops'] },
  { href: '/staff/alerts', label: 'Alerts', group: 'today' }, { href: '/staff/approvals', label: 'Approvals', group: 'today', more: 'refund change' },
  { href: '/staff/bookings', label: 'Slot requests', group: 'sales', more: 'bookings quotes' }, { href: '/staff/leads', label: 'Leads', group: 'sales' }, { href: '/staff/chat', label: 'Live chat', group: 'sales' },
  { href: '/staff/phone', label: 'Texts and calls', group: 'sales', more: 'phone sms' }, { href: '/staff/advertisers', label: 'Advertisers', group: 'sales', more: 'customers' },
  { href: '/staff/my-page', label: 'My page', group: 'sales', more: 'personal page plan pro domain', roles: ['sales'] },
  { href: '/staff/runs', label: 'Runs', group: 'runs', more: 'calendar dates' }, { href: '/staff/routes', label: 'Routes', group: 'runs', more: 'streets proof photos', roles: ['admin', 'ops'] }, { href: '/staff/print', label: 'Print orders', group: 'runs', more: 'printer', roles: ['admin', 'ops', 'finance'] },
  { href: '/staff/print/partners', label: 'Print partners', group: 'runs', more: 'printers suppliers', roles: ['admin', 'ops', 'finance'] },
  { href: '/staff/supplier-prices', label: 'Supplier prices', group: 'runs', more: 'compare quotes print cost', roles: ['admin', 'ops', 'finance'] },
  { href: '/staff/distributors', label: 'Distributors', group: 'runs', more: 'drops drivers', roles: ['admin', 'ops', 'finance'] }, { href: '/staff/outreach', label: 'Outreach', group: 'runs', more: 'recruit find new distributors partners prospects', roles: ['admin', 'ops'] },
  { href: '/staff/incidents', label: 'Incidents', group: 'runs' },
  { href: '/staff/accounting', label: 'Accounting', group: 'money', more: 'books ledger tax', money: true }, { href: '/staff/invoices', label: 'Invoices', group: 'money', more: 'bill charge anyone pay link', money: true }, { href: '/staff/gift-cards', label: 'Gift cards', group: 'money', more: 'voucher credit', money: true }, { href: '/staff/bills', label: 'Bills to pay', group: 'money', more: 'suppliers printer', money: true },
  { href: '/staff/payout-run', label: 'Payout run', group: 'money', more: 'pay distributors partners team tips approve', money: true }, { href: '/staff/statements', label: 'Statements', group: 'money', more: 'distributor monthly statement month', money: true },
  { href: '/staff/finance', label: 'Money in and margin', group: 'money', more: 'profit cost run month report finance', money: true },
  { href: '/staff/expenses', label: 'Expenses', group: 'money', more: 'receipt subscription cost pay back', money: true },
  { href: '/staff/tips', label: 'Tips', group: 'money', more: 'gratuity', roles: ['admin', 'sales', 'finance'] }, { href: '/staff/reconciliation', label: 'Reconciliation', group: 'money', more: 'bank', money: true }, { href: '/staff/evidence', label: 'Fee evidence', group: 'money', money: true }, { href: '/staff/disputes', label: 'Card disputes', group: 'money', more: 'chargeback', money: true },
  { href: '/staff/results', label: 'Results', group: 'growth', more: 'scans enquiries qr' }, { href: '/staff/visitors', label: 'Visitors', group: 'growth', more: 'traffic map live', sales: true }, { href: '/staff/seo', label: 'SEO', group: 'growth', more: 'google search' }, { href: '/staff/places', label: 'Places', group: 'growth', more: 'cities' },
  { href: '/staff/social', label: 'Content', group: 'growth', more: 'social posts', sales: true }, { href: '/staff/promos', label: 'Promo codes', group: 'growth', more: 'discount' }, { href: '/staff/promo-calendar', label: 'Promo calendar', group: 'growth', more: 'sale event greeting email plan', sales: true },
  { href: '/staff/referral-partners', label: 'Referral partners', group: 'growth', roles: ['admin', 'sales', 'finance'] }, { href: '/staff/reviews', label: 'Reviews', group: 'growth', roles: ['admin', 'sales', 'ops'] },
  { href: '/staff/documents', label: 'Documents to sign', group: 'records', more: 'pdf signature contract agreement form fill sign', roles: ['admin', 'sales', 'ops'] },
  { href: '/staff/data-checks', label: 'Details to fix', group: 'records', more: 'missing' }, { href: '/staff/logs', label: 'Logs', group: 'records', more: 'activity audit' }, { href: '/staff/bug-reports', label: 'Bug reports', group: 'records' },
  { href: '/staff/guide', label: 'Guide', group: 'records', more: 'help how to' }, { href: '/staff/academy', label: 'Academy', group: 'records', more: 'training' },
  { href: '/staff/notifications', label: 'Email choices', group: 'settings', more: 'notifications' }, { href: '/staff/terms', label: 'Updated terms', group: 'settings', admin: true }, { href: '/staff/settings', label: 'Settings', group: 'settings', more: 'prices rates areas staff', admin: true },
  { href: '/staff/staff-pages', label: 'Staff pages', group: 'settings', more: 'personal pages pro plan take down', admin: true }, { href: '/staff/self-healing', label: 'Self-healing', group: 'settings', admin: true }, { href: '/staff/reply-channels', label: 'Reply channels', group: 'settings', admin: true }, { href: '/staff/lens', label: 'Lens', group: 'settings', admin: true },
  { href: '/staff/academy-setup', label: 'Academy setup', group: 'settings', admin: true }, { href: '/staff/deck', label: 'Investor deck', group: 'settings', admin: true }, { href: '/staff/investors', label: 'Investors', group: 'settings', admin: true }
];

/** The menu items a role sees, in menu order. */
export const navFor = (role: string): NavItem[] => NAV.filter((n) => (!n.admin || role === 'admin') && (!n.money || role === 'admin' || role === 'finance') && (!n.sales || role === 'admin' || role === 'sales')
  && (!n.roles || n.roles.includes(role)));

export interface NavGroup { id: GroupId; label: string; count: number; items: Array<{ href: string; label: string; count: number }> }
/** The menu of a role: at most 7 groups, each with its pages and what waits behind them. A group with no page is left out. */
export function groupsFor(role: string, counts: Record<string, number> = {}): NavGroup[] {
  const mine = navFor(role);
  return GROUPS.map((g) => {
    const items = mine.filter((n) => n.group === g.id).map((n) => ({ href: n.href, label: n.label, count: counts[n.href] ?? 0 }));
    return { ...g, items, count: items.reduce((t, i) => t + i.count, 0) };
  }).filter((g) => g.items.length > 0);
}

/** The menu page an address belongs to: the longest one it starts with ("/staff/print/partners" before "/staff/print"). */
export function currentHref(path: string, items: ReadonlyArray<{ href: string }>): string | null {
  const hit = items.filter((i) => path === i.href || (i.href !== '/staff' && path.startsWith(`${i.href}/`))).sort((a, b) => b.href.length - a.href.length)[0];
  return hit?.href ?? null;
}
export const countText = (n: number): string => (n > 99 ? '99+' : String(n));

/** True when a path is a page for Admin, or for Sales and Admin, that this role may not open (the site redirects to /staff). */
export const roleBlocked = (role: string, path: string): boolean => role !== 'admin' && NAV.some((n) => (n.admin || (n.sales && role !== 'sales')) && (path === n.href || path.startsWith(`${n.href}/`)));
