/** Documents to sign: the words of the site's src/features/documents/model.ts (tests/unit/documents.test.ts keeps them the same). */
export const STATE_WORD = { draft: 'Not sent yet', sent: 'Sent', opened: 'Opened', signed: 'Signed', withdrawn: 'Withdrawn', expired: 'Link expired' } as const;
export const PARTY_WORD = { advertiser: 'Advertiser', distributor: 'Distributor', printer: 'Print partner', other: 'Someone else' } as const;
export interface DocRow { id: string; number: string; title: string; state: keyof typeof STATE_WORD; party_kind: keyof typeof PARTY_WORD; signer_name: string; signer_email: string; created_at: string; sent_at: string | null; opened_at: string | null; signed_at: string | null; withdrawn_at: string | null; expires_at: string | null; can_remind: boolean; signed_file: string | null }
export interface DocView extends DocRow { after_note: string | null }
