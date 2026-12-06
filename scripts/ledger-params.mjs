// How AdRunners renders the @almash/ledger templates (@almash/kit/ledger). One place, used by the migration writer and by
// the test that keeps the installed ledger equal to the package. Dates are Toronto dates, never UTC days.
export const LEDGER_PARAMS = {
  TZ: 'America/Toronto', STAFF_TABLE: 'app.staff', PARTY_TABLE: 'app.advertiser', PAYABLE_CODE: '2000', PAYABLE_NAME: 'Distributor payouts payable',
  CURRENCY_SQL: "'CAD'::text", TO_BASE_SQL: 'p_cents', ACCOUNTING_URL: '/staff/accounting',
};
export const BEGIN = '-- >>> @almash/ledger (rendered, do not edit by hand)';
export const END = '-- <<< @almash/ledger';
export async function ledgerSql(opt = { only: ['functions'], replace: true }) {
  const { render, LEDGER_VERSION } = await import('../node_modules/@almash/kit/bin/ledger-render.mjs');
  return { version: LEDGER_VERSION, sql: `${render('core', LEDGER_PARAMS, opt)}\n${render('kit-payments', LEDGER_PARAMS, opt)}` };
}
