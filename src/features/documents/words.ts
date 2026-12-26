import type { SignWords } from '@almash/kit/sign-docs'

/** The words of AdRunners for the kit's documents to sign; the phone app keeps the same party words (tests/unit/documents.test.ts). */
export const SIGN_WORDS: SignWords = { brand: 'AdRunners', find: 'an advertiser, distributor or print partner', party: { advertiser: 'Advertiser', distributor: 'Distributor', printer: 'Print partner' }, timeZone: 'America/Toronto', base: '/staff/documents', api: '/api/staff/sign-doc' }
/** What each role finds in the search of the signer. */
export const signWords = (role: string): SignWords => ({ ...SIGN_WORDS, find: role === 'sales' ? 'an advertiser' : role === 'ops' ? 'a distributor or print partner' : SIGN_WORDS.find })
