/** Cents as dollars with cents, the way every page and email shows money ($1,234.50). */
export const dollarsCents = (cents: number | null | undefined): string =>
  typeof cents === 'number' && Number.isFinite(cents) ? `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''
