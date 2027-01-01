import { SITE_DOMAIN } from './domain'

/** The addresses whose email the mail door reads: our desks, and the one advertisers send e-Transfers to (Settings), which may be another. */
export const mailDesks = (pay: string | null | undefined): string[] => [...new Set([...['hello', 'support', 'billing', 'privacy'].map((d) => `${d}@${SITE_DOMAIN}`), ...(pay?.trim() ? [pay.trim().toLowerCase()] : [])])]
