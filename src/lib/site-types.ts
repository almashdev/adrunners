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
/** The phone number as digits for tel: links; empty when the shared line is not set yet. */
export const phoneDigits = (s: SiteData): string => setting(s, 'phone').replace(/[^\d+]/g, '');
