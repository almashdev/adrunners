import { ICONS, type IconName } from './icons-data.ts';

// Which icon stands for a site path or for a glyph the server sends with a card. Pure (icon-names.test.ts).
const GLYPH: Record<string, IconName> = {
  '🗺️': 'map', '🗺': 'map', '🎨': 'palette', '🚶': 'footprints', '📞': 'phone', '📧': 'mail', '📍': 'map-pin', '🖨️': 'printer', '🖨': 'printer', '👁️': 'eye', '👁': 'eye', '⚡': 'zap', '✓': 'check', '🏆': 'trophy',
  '➕': 'plus', '→': 'arrow-right', '🏡': 'house', '🏘️': 'building-2', '🏘': 'building-2', '🏙️': 'building-2', '🏙': 'building-2', '🌆': 'building-2', '🏞️': 'trees', '🏞': 'trees'
};
/** The icon for a glyph or a lucide name; null when it is neither (the text is then drawn as it is). */
export const iconOf = (glyph: string | null | undefined): IconName | null => (!glyph ? null : glyph in ICONS ? (glyph as IconName) : GLYPH[glyph] ?? null);

const PATHS: Array<[string, IconName]> = [
  ['/staff/my-page', 'circle-user'], ['/staff/staff-pages', 'user'], ['/staff/bookings', 'calendar-days'], ['/staff/leads', 'user-plus'], ['/staff/inbox', 'mail'], ['/staff/unanswered', 'inbox'], ['/staff/chat', 'message-circle'], ['/staff/reviews', 'star'], ['/staff/incidents', 'siren'], ['/staff/todos', 'list-todo'],
  ['/staff/approvals', 'clipboard-check'], ['/staff/advertisers', 'briefcase'], ['/staff/data-checks', 'file-check'], ['/staff/documents', 'pencil'], ['/staff/supplier-prices', 'scale'], ['/staff/evidence', 'camera'], ['/staff/social', 'image'], ['/staff/promos', 'percent'], ['/staff/promo-calendar', 'calendar-days'], ['/staff/accounting', 'landmark'],
  ['/staff/reconciliation', 'scale'], ['/staff/distributors', 'footprints'], ['/staff/referral-partners', 'handshake'], ['/staff/runs', 'truck'], ['/staff/phone', 'phone'], ['/staff/visitors', 'globe'], ['/staff/alerts', 'bell'], ['/staff/seo', 'search'],
  ['/staff/logs', 'activity'], ['/staff/guide', 'book-open'], ['/staff/academy-setup', 'wrench'], ['/staff/academy', 'graduation-cap'], ['/staff/notifications', 'mail'], ['/staff/terms', 'file-text'], ['/staff/settings', 'settings'], ['/staff/self-healing', 'heart-pulse'],
  ['/staff/reply-channels', 'message-circle'], ['/staff/lens', 'video'], ['/staff/deck', 'chart-column'], ['/staff/investors', 'trending-up'], ['/staff/disputes', 'scale'], ['/staff/bug-reports', 'bug'], ['/staff/places', 'map'], ['/staff/print', 'printer'], ['/staff/results', 'chart-column'], ['/staff/waitlist', 'clock'], ['/staff', 'layout-grid'],
  ['/account/notifications', 'bell'], ['/account/password', 'lock'], ['/account', 'circle-user'], ['/sign-in', 'log-in'], ['/sign-up', 'user-plus'], ['/investor', 'trending-up'],
  ['/advertise', 'megaphone'], ['/pricing', 'tag'], ['/bundles', 'layers'], ['/request', 'send'], ['/how-it-works', 'route'], ['/areas', 'map-pin'], ['/reviews', 'star'], ['/run-news', 'bell'], ['/guide', 'book-open'], ['/blog', 'newspaper'], ['/compare', 'scale'], ['/faq', 'circle-help'], ['/about', 'info'], ['/contact', 'mail'],
  ['/careers', 'briefcase'], ['/partners', 'handshake'], ['/privacy', 'shield-check'], ['/terms', 'file-text'], ['/cancellation', 'refresh-cw'], ['/notes', 'pencil'], ['/distribution', 'door-open'], ['/services', 'package'], ['/deliver', 'footprints'], ['/design', 'palette'], ['/campaign', 'target'], ['/schedule', 'calendar-days'], ['/for', 'building-2'], ['/in', 'map']
];
/** The icon for a site path (the longest match wins, on whole segments), or null. */
export function pathIcon(href: string): IconName | null {
  if (href.startsWith('tel:')) return 'phone';
  if (href.startsWith('mailto:')) return 'mail';
  const p = href.split(/[?#]/)[0]!;
  let best: [string, IconName] | null = null;
  for (const x of PATHS) if ((p === x[0] || p.startsWith(`${x[0]}/`)) && (!best || x[0].length > best[0].length)) best = x;
  return best ? best[1] : null;
}
