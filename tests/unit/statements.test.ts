import { describe, expect, it } from 'vitest';
import { buildEmail } from '@/emails/catalogue';
import { monthWords, statementLine, statementTotals, statementView, type MonthStatement } from '@/features/partner/copy';
import { mailVars } from '@/server/mail';
import { statementPdf } from '@/server/pdf';

const s: MonthStatement = { month: '2026-12-01', sent_at: null, opening_cents: 1000, earned_cents: 8500, tips_cents: 500, paid_cents: 12000, closing_cents: -2000, doors: 1000,
  lines: [{ kind: 'drop', on: '2026-12-04', amount_cents: 8500, doors: 1000, rate_cents: 8500, area: 'Sample Area', method: null }, { kind: 'tip', on: '2026-12-05', amount_cents: 500, doors: null, rate_cents: null, area: null, method: null },
    { kind: 'payout', on: '2026-12-20', amount_cents: -12000, doors: null, rate_cents: null, area: null, method: 'etransfer' }] };

describe('the monthly statement (0202)', () => {
  it('says each amount once, and the totals add up to what is open', () => {
    expect(monthWords('2026-12-01')).toBe('December 2026');
    expect(s.opening_cents + s.lines.reduce((n, l) => n + l.amount_cents, 0)).toBe(s.closing_cents);
    expect(statementTotals(s).at(-1)).toEqual(['Paid ahead: it comes off the next payment', '-$20.00']);
    expect(statementLine(s.lines[0]!)).toEqual(['1,000 doors in Sample Area at $85.00 per 1,000', '$85.00']);
    expect(statementView(s, (d) => d).rows).toHaveLength(3);
  });
  it('the email opens the month on the private page', () => {
    const v = mailVars({ code: 'distributor_statement_ready', vars: { name: 'Sam Sample', month: '2026-12-01', closing_cents: 9697, earned_cents: 8500, tips_cents: 0, paid_cents: 0, token: 'a'.repeat(64) } }, 'https://example.test');
    expect(v.url).toBe(`https://example.test/my-statement/${'a'.repeat(64)}?month=2026-12#monthly`);
    const m = buildEmail('distributor_statement_ready', v as never, { origin: 'https://example.test', supportEmail: 'help@example.test' } as never);
    expect(m.subject).toBe('Your AdRunners statement for December 2026');
    expect(JSON.stringify(m)).toContain('$96.97');
  });
  it('the PDF is made', async () => {
    const b = await statementPdf({ ...s, name: 'Sam Sample', status: 'sent' }, { name: 'AdRunners', origin: 'https://example.test', support_email: 'help@example.test' });
    expect(Buffer.from(b.slice(0, 5)).toString()).toBe('%PDF-');
  });
});
