// Every screen of every person, for walk.mjs. "$name" is filled from the file of test links and tokens (PEOPLE). "tab:X" presses a tab.
const staff = (role, list) => list.map((p) => [role, p]);
export const SCREENS = [
  ...['/', 'tab:Menu', '/advertise', '/pricing', '/request', '/bundles', '/how-it-works', '/areas', '/areas/oakville', '/faq', '/about', '/contact', '/careers', '/partners', '/deliver', '/privacy', '/terms', '/cancellation', '/guide', '/blog', '/notes', '/compare', '/distribution', '/for', '/in', '/campaign', '/schedule', '/design', '/c/maplebrook-dental', '/waitlist/$WL', '/sign-in', '/sign-up', '/reset-password', '/auth/confirm?t=x&k=signup', '/unsubscribe', '/investor/sign-in', '/staff', '/nope'].map((p) => ['visitor', p]),
  ...['tab:Your slots', 'tab:Updates', 'tab:Settings', '/account', '/account/notifications', '/account/password', '/my-request/$T0', '/my-request/$T1', '/my-request/$T2', '/pay/$pay', '/review/$T1', '/account?delete=1', '/request'].map((p) => ['advertiser', p]),
  ...['tab:Routes', 'tab:Statement', 'tab:Bank account', 'tab:Account'].map((p) => ['distributor', p]),
  ...['tab:Print order', 'tab:Account'].map((p) => ['printer', p]),
  ...['tab:My page', 'tab:Account'].map((p) => ['referral', p]),
  ...['tab:Dashboard', 'tab:Documents', 'tab:Updates', 'tab:Account'].map((p) => ['investor', p]),
  ...staff('admin', ['tab:Overview', 'tab:More', 'tab:Slot requests', '/staff/bookings/$B0', '/staff/bookings/$B2', '/staff/leads', '/staff/leads?id=$lead', '/staff/todos', '/staff/approvals', '/staff/advertisers', '/staff/advertisers/$adv', '/staff/runs', '/staff/runs/$run', '/staff/routes', '/staff/routes/$route', '/staff/distributors', '/staff/distributors/$dist', '/staff/print', '/staff/print/$po', '/staff/print/partners', '/staff/bills', '/staff/tips', '/staff/results', '/staff/referral-partners', '/staff/referral-partners/$refp', '/staff/accounting', '/staff/reconciliation', '/staff/disputes', '/staff/promos', '/staff/evidence', '/staff/data-checks', '/staff/inbox', '/staff/inbox?c=$conv', '/staff/chat', '/staff/phone', '/staff/phone?thread=$th', '/staff/visitors', '/staff/lens', '/staff/social', '/staff/seo', '/staff/places', '/staff/reviews', '/staff/incidents', '/staff/alerts', '/staff/logs', '/staff/unanswered', '/staff/notifications', '/staff/reply-channels', '/staff/bug-reports', '/staff/bug-reports?id=$bug', '/staff/self-healing', '/staff/settings', '/staff/terms', '/staff/deck', '/staff/investors', '/staff/guide', '/staff/academy', '/staff/academy/$sec', '/staff/academy-setup']),
  ...staff('sales', ['tab:Overview', 'tab:Leads', 'tab:Slot requests', 'tab:Inbox', '/staff/inbox?c=$conv', 'tab:More', '/staff/bookings/$B0', '/staff/settings']),
  ...staff('operations', ['tab:Overview', 'tab:Runs', 'tab:Slot requests', 'tab:To do', 'tab:More', '/staff/routes/$route', '/staff/print/$po']),
  ...staff('finance', ['tab:Overview', 'tab:Accounting', 'tab:Approvals', 'tab:Reconciliation', 'tab:More', '/staff/bills'])
];
/** Points, and what the system keeps free: top, right, bottom, left. iPhone Duo folded and open keeps 84 at the right for its side bar. */
export const DEVICES = {
  'duo-closed': [466, 678, [0, 84, 34, 0]], 'duo-wide': [951, 669, [0, 84, 34, 0]], 'duo-tall': [669, 951, [82, 0, 34, 0]], 'duo-split': [469, 669, [0, 0, 34, 0]],
  iphone: [402, 874, [62, 0, 34, 0]], 'iphone-small': [375, 812, [50, 0, 34, 0]], 'iphone-side': [874, 402, [0, 62, 21, 62]], ipad: [1032, 1376, [24, 0, 20, 0]], 'ipad-side': [1376, 1032, [24, 0, 20, 0]]
};
