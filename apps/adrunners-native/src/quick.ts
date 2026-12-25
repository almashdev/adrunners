import type { QuickAction } from '@almash/kit/native-app/glance';
// The app icon's long-press menu, for the first of the person's roles in this list. Every path is a page of the app (glance.test.ts checks it).
const a = (id: string, title: string, symbol: string, path: string): QuickAction => ({ id, title, symbol, path });
const todos = a('todos', 'To dos', 'checklist', '/staff/todos'), requests = a('requests', 'Slot requests', 'tray.full.fill', '/staff/bookings');
export const QUICK: ReadonlyArray<readonly [string, readonly QuickAction[]]> = [
  ['distributor', [a('routes', 'My routes', 'map.fill', '/my-routes'), a('contact', 'Contact us', 'phone', '/contact')]],
  ['admin', [requests, a('approvals', 'Approvals', 'checkmark.circle', '/staff/approvals'), a('runs', 'Runs', 'shippingbox.fill', '/staff/runs'), todos]],
  ['sales', [a('leads', 'Leads', 'person.fill', '/staff/leads'), requests, a('chat', 'Live chat', 'bubble.left.fill', '/staff/chat'), todos]],
  ['ops', [a('runs', 'Runs', 'shippingbox.fill', '/staff/runs'), a('routes', 'Routes', 'map.fill', '/staff/routes'), requests, todos]],
  ['finance', [a('approvals', 'Approvals', 'checkmark.circle', '/staff/approvals'), a('bank', 'Reconciliation', 'building.columns', '/staff/reconciliation'), a('accounting', 'Accounting', 'chart.bar', '/staff/accounting'), todos]],
  ['advertiser', [a('request', 'Book a slot', 'plus.circle', '/request'), a('slots', 'My slots', 'calendar', '/account'), a('design', 'Design a piece', 'paintbrush.fill', '/design')]],
  ['public', [a('request', 'Book a slot', 'plus.circle', '/request'), a('prices', 'Prices', 'tag.fill', '/pricing'), a('deliver', 'Deliver for us', 'figure.walk', '/deliver'), a('contact', 'Contact us', 'phone', '/contact')]]
];
