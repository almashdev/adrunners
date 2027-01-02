// The payout run (0210): one set of words for the website and the app copy (apps/adrunners-native/src/screens/staff/ops/StaffPayoutRun.tsx).
export interface DueRow { kind: string; party_id: string; name: string; method: string | null; send_to: string | null; amount_cents: number; tips_cents: number; payout_id: string | null; later_cents: number; left_out: boolean }
export interface RunItem { id: string; amount_cents: number; kind: string; name: string; status: string; bank: string | null; paid_on: string | null; method: string | null; reference: string | null; url: string }
export interface PayoutRuns { due: DueRow[]; total_cents: number; bank_on: boolean; asked: boolean; runs: Array<{ id: string; number: string; approved_at: string; approved_by: string | null; amount_cents: number; items: RunItem[] }> }
export const PARTY: Record<string, string> = { distributor: 'Distributor', partner: 'Referral partner', staff: 'Tips of our team' }
export const PAY_WAY: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', cash: 'Cash', payroll: 'With their pay', other: 'Another way' }
export const ITEM_STATE: Record<string, string> = { prepared: 'To pay', paid: 'Paid', cancelled: 'Cancelled', changed: 'In a later run' }
