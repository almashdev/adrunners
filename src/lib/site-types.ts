import type { Site } from '@/emails/catalogue';

// The shape of app.site_data(): what the public site reads in one call.
export interface SiteRun { id: string; run_date: string; capacity: number; open_slots: number; taken: string[] }
export interface SiteArea {
  slug: string; name: string; icon: string | null; headline: string; intro: string; meta_title: string; meta_description: string;
  dist_mult: number; households: number | null; updated_at: string; runs: SiteRun[];
  /** Slugs of the other areas, the nearest first. */ near: string[];
  /** The coverage map an Admin uploaded (served at /area-map/<slug>), or null. v changes on each upload. */
  map: { type: 'image/png' | 'image/jpeg' | 'application/pdf'; label: string | null; v: number } | null;
}
export interface SiteData {
  settings: Record<string, string | number | boolean>;
  areas: SiteArea[];
  slot_types: Array<{ id: string; name: string }>;
  industries: Array<{ id: string; name: string }>;
  rates: Array<{ kind: string; key: string; value: number }>;
}
export const setting = (s: SiteData, key: string): string => String(s.settings[key] ?? '');
/** Who to write to in a sentence ("Write to ..."): our address, or the contact page while the saved one is on the name we lost (0125 reads that as empty). */
export const CONTACT_US = 'us on the contact page';
export const writeTo = (email: string): { href: string; text: string } => (email ? { href: `mailto:${email}`, text: email } : { href: '/contact', text: CONTACT_US });
/** What every email says about us. prefsUrl is the reader's own link to their email choices. */
export const emailSite = (s: SiteData, prefsUrl?: string): Site => ({ origin: setting(s, 'site_origin'), supportEmail: setting(s, 'support_email'), phone: setting(s, 'phone') || undefined, mailAddress: setting(s, 'mail_address') || undefined, prefsUrl });
/** Our own web address (app.own_address, 0112), or null while it is being set up. Every link, code and card we hand out for people
 *  to share starts here: without it they show ADDRESS_SOON instead. */
export const ownAddress = (s: SiteData): string | null => setting(s, 'own_address') || null;
export const ADDRESS_SOON = 'Our web address is being set up. Links and codes come back when it is ready.';
export const bareAddress = (a: string): string => a.replace(/^https?:\/\/(www\.)?/, '');
/** The phone number as digits for tel: links; empty when the shared line is not set yet. */
export const phoneDigits = (s: SiteData): string => setting(s, 'phone').replace(/[^\d+]/g, '');
