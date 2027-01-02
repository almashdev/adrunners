import 'server-only';
import { setting, type SiteData } from '@/lib/site-types';
import type { GiftPage, Invoice } from './account';
import { rpc } from './db';
import { invoicePdf } from './pdf';
import { siteData } from './site';

// An invoice and a gift card by the long link of their page (0198): the site's pages and the app's API read them here.
const TOKEN = /^[0-9a-f]{64}$/;
export type InvoicePage = Invoice & { hst_number: string | null };
export const invoiceBy = async (token: string): Promise<InvoicePage | null> => (TOKEN.test(token) ? rpc<InvoicePage | null>('invoice_public', { p_token: token }) : null);
export const giftBy = async (token: string): Promise<GiftPage | null> => (TOKEN.test(token) ? rpc<GiftPage | null>('gift_public', { p_token: token }) : null);
/** 'on': on sale. 'use': a card that was sold still pays for a slot. 'off': nobody sees a word about them. */
export const giftState = (): Promise<'on' | 'use' | 'off'> => rpc<'on' | 'use' | 'off'>('gift_cards_state', {});

/** The amounts to pick from, inside the limits of Settings. */
export function giftAmounts(site: SiteData): { amounts: number[]; min_cents: number; max_cents: number } {
  const min_cents = Number(site.settings.gift_min_cents) || 2500, max_cents = Number(site.settings.gift_max_cents) || 100_000;
  return { amounts: [50, 100, 250, 500, 1000].filter((a) => a * 100 >= min_cents && a * 100 <= max_cents).slice(0, 3), min_cents, max_cents };
}

export async function invoiceFile(token: string): Promise<Response | null> {
  const i = await invoiceBy(token).catch(() => null);
  if (!i) return null;
  const site = await siteData();
  const pdf = await invoicePdf(i, { name: 'AdRunners', origin: setting(site, 'site_origin'), support_email: setting(site, 'support_email') });
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="adrunners-${i.status === 'paid' ? 'receipt' : 'invoice'}-${i.number}.pdf"`,
    'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
