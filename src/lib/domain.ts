// The one place that decides the site's web address. SITE_DOMAIN (environment) wins; without it the default below is used.
// Everything that names the domain is worked out here: the web address, the emails, the sender. scripts/set-domain.mjs
// changes the default (and what cannot read it: store texts, samples, docs). Steps for go-live: docs/hosting/domain-switch.md.
export const DEFAULT_DOMAIN = 'adrunners.ca';
const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
export const isDomain = (d: string): boolean => DOMAIN.test(d);

const LOCAL = /^(localhost|127\.|0\.0\.0\.0|\[)/;
/** SITE_DOMAIN, else the host of APP_URL when it is a real public address, else the default. A wrong value is never used. */
export function domainFrom(e: { SITE_DOMAIN?: string; APP_URL?: string; APP_ENV?: string }): string {
  const set = (e.SITE_DOMAIN ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (isDomain(set)) return set;
  try {
    const host = new URL(e.APP_URL ?? '').hostname.replace(/^www\./, '');
    if (e.APP_ENV === 'production' && !LOCAL.test(host) && isDomain(host)) return host;
  } catch { /* no address set */ }
  return DEFAULT_DOMAIN;
}
/** What each setting that names the domain should read. The database keeps them; Admin shows the ones that differ. */
export const domainSettings = (d: string) => ({
  site_origin: `https://${d}`, support_email: `sales@${d}`, from_email: `AdRunners <hello@mail.${d}>`, staff_alert_email: `sales@${d}`, etransfer_email: `sales@${d}`,
}) as const;
export type DomainSetting = keyof ReturnType<typeof domainSettings>;
/** The saved settings that point at another domain, with what they should be. An address on another domain is reported, not judged: an Admin decides. */
export function wrongDomain(saved: Record<string, unknown>, d: string): Array<{ key: DomainSetting; now: string; want: string }> {
  return (Object.entries(domainSettings(d)) as Array<[DomainSetting, string]>).flatMap(([key, want]) => {
    const now = typeof saved[key] === 'string' ? (saved[key] as string) : '';
    const at = now.replace(/^https?:\/\//, '').replace(/^.*@/, '').replace(/[>/\s].*$/, '').toLowerCase();
    return !now || at === d || at.endsWith(`.${d}`) ? [] : [{ key, now, want }];
  });
}
