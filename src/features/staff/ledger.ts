import { ledgerTables as tables, type LedgerTable } from '@almash/kit/ledger';
import { dollarsCents } from '@/lib/money';

// AdRunners' books are the @almash/ledger package (@almash/kit/ledger): this file only gives it AdRunners' words and money format.
export { VIEWS, isDay, isView, ledgerCsv, type LedgerTable, type LedgerView } from '@almash/kit/ledger';
/** The tables for one view. `plain` writes amounts as 1234.56 (for the CSV), else as money. */
export const ledgerTables = (d: Record<string, unknown>, plain = false): LedgerTable[] =>
  tables(d, plain, { party: 'Advertiser or distributor', payee: 'Distributor', money: (cents) => dollarsCents(cents) });
