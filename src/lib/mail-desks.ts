import { SITE_DOMAIN } from './domain'

/** The addresses whose email the mail door reads: our desks, and those of Settings, which may be others: the address advertisers send e-Transfers
 *  to and the one the site asks people to write to. */
export const mailDesks = (...more: Array<string | null | undefined>): string[] => [...new Set([...['hello', 'support', 'billing', 'privacy'].map((d) => `${d}@${SITE_DOMAIN}`), ...more.flatMap((a) => (a?.trim() ? [a.trim().toLowerCase()] : []))])]
