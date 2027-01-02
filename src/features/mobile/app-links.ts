// Universal links and app links for the native app (apps/adrunners-native, bundle and package ca.adrunners.app): the two
// files the stores read from our domain's /.well-known. Pure (tests/unit/app-links.test.ts). With no Apple Team ID or
// Android fingerprint set the files answer 404, so the site never claims a link it cannot back.
export const APP_ID = 'ca.adrunners.app';
/** The first path segments the app opens (the whole website). The browser keeps /sso and /account/almash (the sign-ins), /api and the files. Same list as
 *  apps/adrunners-native/brand.json linkPrefixes, which feeds the Android filters (tests/unit/app-links.test.ts keeps them equal). */
export const APP_PREFIXES: readonly string[] = ['about',  'account/notifications',  'account/password',  'advertise',  'app',  'area-map',  'areas',  'auth',  'blog',  'bundles',  'call',  'campaign',  'cancellation',  'careers',  'compare',  'contact',  'deliver',  'design',  'distribution',  'faq',  'for',  'gift-cards',  'guide',  'how-it-works',  'in',  'investor',  'invoice',  'my-partner',  'my-request',  'my-routes',  'my-statement',  'notes',  'notifications',  'p',  'partners',  'pay',  'pricing',  'print-job',  'privacy',  'request',  'reset-password',  'review',  'schedule',  'services',  'sign-in',  'sign-up',  'staff',  'terms',  'unsubscribe',  'waitlist'];
/** One page without what is under it: /account opens the app, /account/almash (the Almash login's round trip) stays in the browser that began it. */
export const APP_EXACT: readonly string[] = ['', 'account'];
export const APP_PATHS: readonly string[] = [...APP_EXACT.map((p) => `/${p}`), ...APP_PREFIXES.flatMap((p) => [`/${p}`, `/${p}/*`])];

export function appleAssociation(teamId: string | undefined): object | null {
  if (!teamId || !/^[A-Z0-9]{10}$/.test(teamId)) return null;
  return { applinks: { details: [{ appIDs: [`${teamId}.${APP_ID}`], components: APP_PATHS.map((p) => ({ '/': p })) }] } };
}

export function assetLinks(fingerprints: string | undefined): object[] | null {
  const list = (fingerprints ?? '').split(',').map((f) => f.trim().toUpperCase()).filter(Boolean);
  if (!list.length || !list.every((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f))) return null;
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: list } }];
}
