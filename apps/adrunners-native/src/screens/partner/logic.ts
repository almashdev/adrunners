// Pure logic for the partner screens (no React Native import, so node --test runs it): what was pasted, the sign-in words,
// the document list limit, the bank form checks and the file name a PDF is saved under.

/** The investor sign-in words, the same as the website's (kit investor ui: InvestorSignIn). Drift is tested in src/partner.test.ts. */
export const SIGN_IN = {
  title: (business: string) => `${business} investor portal`,
  sent: 'If that address belongs to an investor, a sign-in link is on its way. It works once, for 30 minutes.',
  out: 'You are signed out.',
  linkBad: 'That sign-in link was used or has expired. Ask for a new one below.',
  emailBad: 'Enter the email address your invitation went to.',
  email: 'Email address',
  send: 'Email me a sign-in link',
  note: 'No password: each sign-in is a one-time link sent to the address on your invitation.'
} as const;

export type Pasted = { kind: 'investor'; link: string } | { kind: 'partner'; token: string } | null;
/** What a person pasted or opened: the emailed investor link, a referral partner, distributor or printer link, or a bare token of either. */
export function readPasted(text: string): Pasted {
  const v = text.trim().slice(0, 600);
  const inv = /\/investor\/in\/([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(v);
  if (inv) return { kind: 'investor', link: inv[1]! };
  const par = /\/(?:my-partner|my-statement|my-routes|print-job)\/([0-9a-f]{64})(?![0-9a-f])/.exec(v);
  if (par) return { kind: 'partner', token: par[1]! };
  if (/^[0-9a-f]{64}$/.test(v)) return { kind: 'partner', token: v };
  if (/^[A-Za-z0-9_-]{43}$/.test(v)) return { kind: 'investor', link: v };
  return null;
}

export interface Section { key: string; label: string; items: Array<{ id: string }> }
/** The first `limit` documents across the sections, as the dashboard shows them; a section with none left is dropped. */
export function limitSections<T extends Section>(sections: T[], limit: number): T[] {
  let left = limit;
  const out: T[] = [];
  for (const s of sections) {
    if (left <= 0) break;
    const items = s.items.slice(0, left);
    left -= items.length;
    out.push({ ...s, items });
  }
  return out;
}

export interface BankForm { holder: string; institution_no: string; transit_no: string; account_no: string }
/** Hints before the form is sent; the database makes the final decision with the same words. */
export function bankErrors(f: BankForm): Partial<Record<keyof BankForm, string>> {
  const e: Partial<Record<keyof BankForm, string>> = {};
  if (f.holder.trim().length < 2) e.holder = 'Type the name on the bank account.';
  if (!/^\d{3}$/.test(f.institution_no)) e.institution_no = 'The institution number is 3 digits.';
  if (!/^\d{5}$/.test(f.transit_no)) e.transit_no = 'The transit number is 5 digits.';
  const n = f.account_no.replace(/\D/g, '');
  if (n.length < 7 || n.length > 12) e.account_no = 'Type the account number (7 to 12 digits).';
  return e;
}

/** A file name safe for the phone's cache folder, always ending .pdf. */
export function pdfName(name: string | null | undefined): string {
  const base = (name ?? '').replace(/[^\w.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').replace(/\.pdf$/i, '').slice(0, 80);
  return `${base || 'document'}.pdf`;
}
