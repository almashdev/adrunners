// The staff menu, one list for the site's staff layout and the native app (GET /api/m/v1/staff/me). Pure code. The pages a
// person sees depend on the role; the database enforces it (app.door).
export interface NavItem { href: string; label: string; admin?: boolean; money?: boolean; sales?: boolean; roles?: string[] }

export const NAV: readonly NavItem[] = [
  { href: '/staff', label: 'Overview' }, { href: '/staff/bookings', label: 'Slot requests' }, { href: '/staff/leads', label: 'Leads' }, { href: '/staff/unanswered', label: 'Unanswered' }, { href: '/staff/chat', label: 'Live chat' }, { href: '/staff/reviews', label: 'Reviews' }, { href: '/staff/incidents', label: 'Incidents' },
  { href: '/staff/todos', label: 'To do' }, { href: '/staff/approvals', label: 'Approvals' }, { href: '/staff/advertisers', label: 'Advertisers' }, { href: '/staff/data-checks', label: 'Details to fix' }, { href: '/staff/evidence', label: 'Fee evidence', money: true }, { href: '/staff/social', label: 'Content', sales: true }, { href: '/staff/promos', label: 'Promo codes' }, { href: '/staff/accounting', label: 'Accounting' }, { href: '/staff/reconciliation', label: 'Reconciliation', money: true }, { href: '/staff/distributors', label: 'Distributors', roles: ['admin', 'ops', 'finance'] }, { href: '/staff/referral-partners', label: 'Referral partners', roles: ['admin', 'sales', 'finance'] }, { href: '/staff/runs', label: 'Runs' },
  { href: '/staff/routes', label: 'Routes', roles: ['admin', 'ops'] },
  { href: '/staff/phone', label: 'Texts and calls' }, { href: '/staff/visitors', label: 'Visitors' },
  { href: '/staff/alerts', label: 'Alerts' }, { href: '/staff/seo', label: 'SEO' }, { href: '/staff/logs', label: 'Logs' }, { href: '/staff/guide', label: 'Guide' }, { href: '/staff/academy', label: 'Academy' },
  { href: '/staff/notifications', label: 'Email choices' }, { href: '/staff/terms', label: 'Updated terms', admin: true }, { href: '/staff/settings', label: 'Settings', admin: true }, { href: '/staff/self-healing', label: 'Self-healing', admin: true }, { href: '/staff/reply-channels', label: 'Reply channels', admin: true }, { href: '/staff/lens', label: 'Lens', admin: true }, { href: '/staff/academy-setup', label: 'Academy setup', admin: true }, { href: '/staff/deck', label: 'Investor deck', admin: true }, { href: '/staff/investors', label: 'Investors', admin: true }
];

/** The menu items a role sees, in menu order. */
export const navFor = (role: string): NavItem[] => NAV.filter((n) => (!n.admin || role === 'admin') && (!n.money || role === 'admin' || role === 'finance') && (!n.sales || role === 'admin' || role === 'sales')
  && (!n.roles || n.roles.includes(role)) && (n.href !== '/staff/accounting' || role === 'admin' || role === 'finance'));

/** True when a path is an Admin-only page that this role may not open (the site redirects to /staff). */
export const adminOnlyBlocked = (role: string, path: string): boolean => role !== 'admin' && NAV.some((n) => n.admin && (path === n.href || path.startsWith(`${n.href}/`)));
