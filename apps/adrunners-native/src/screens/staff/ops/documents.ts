/** Documents to sign: the words of the kit's sign-docs and of src/features/documents/words.ts (tests/unit/documents.test.ts keeps them the same). */
export const STATE_WORD = { draft: 'Not sent yet', sent: 'Sent', opened: 'Opened', part: 'Partly signed', signed: 'Signed', withdrawn: 'Withdrawn', expired: 'Link ended' } as const;
export const PARTY_WORD: Record<string, string> = { advertiser: 'Advertiser', distributor: 'Distributor', printer: 'Print partner' };
export interface Signer { id: string; name: string; email: string; party_kind: string; opened_at: string | null; signed_at: string | null; link_until: string | null; ended: boolean; can_remind: boolean }
export interface DocRow { id: string; number: string; title: string; state: keyof typeof STATE_WORD; created_at: string; sent_at: string | null; signed_at: string | null; withdrawn_at: string | null; filed: boolean; signers: Signer[] }
export interface DocView extends DocRow { after_note: string | null; any_signed: boolean }
export const partyWord = (kind: string): string => PARTY_WORD[kind] ?? 'Someone else';
