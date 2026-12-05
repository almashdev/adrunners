// Referral partners (0054): the kinds of business and the words shared by the public page, the staff pages and the flyer.
export const PARTNER_KINDS = { print_shop: 'Print shop', agency: 'Marketing agency', association: 'Business association or BIA', business: 'Local business', other: 'Other' } as const;
export type PartnerKind = keyof typeof PARTNER_KINDS;
export const REF_COOKIE = 'adr_ref';
export const PAYOUT_METHOD: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', other: 'Another way' };
export const isRefCode = (c: string): boolean => /^[A-Z0-9]{4,12}$/.test(c);
export const flatWords = (cents: number): string => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
