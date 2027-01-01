import { describe, expect, it } from 'vitest';
import { parseBankLines } from '@/lib/bank-lines';

describe('bank statement lines (0057)', () => {
  it('reads date, description and amount, with or without a header', () => {
    const r = parseBankLines('Date,Description,Amount\n2026-11-04, INTERAC E-TRF, 113.00\n11/06/2026,"DEPOSIT, BRANCH","$1,234.50"\n\n2026-11-07\tBANK FEE\t-42');
    expect(r.problems).toEqual([]);
    expect(r.lines).toEqual([
      { on: '2026-11-04', cents: 11300, text: 'INTERAC E-TRF' },
      { on: '2026-11-06', cents: 123450, text: 'DEPOSIT, BRANCH' },
      { on: '2026-11-07', cents: -4200, text: 'BANK FEE' }]);
  });
  it('reads a debit and a credit column and money out in brackets', () => {
    expect(parseBankLines('2026-11-08,E-TRF SENT,306.97,\n2026-11-09,DEPOSIT,,50\n2026-11-10,FEE,(1.50)').lines.map((l) => l.cents)).toEqual([-30697, 5000, -150]);
  });
  it('a comma before two digits is the point of a French bank file', () => {
    expect(parseBankLines('2026-11-08,DEPOSIT,"12,50"\n2026-11-09,FEE,"(1,50)"\n2026-11-10,DEPOSIT,"1,250"').lines.map((l) => l.cents)).toEqual([1250, -150, 125000]);
  });
  it('never guesses: two amounts or an unreadable row are reported', () => {
    expect(parseBankLines('2026-11-08,E-TRF,306.97,1200.00').problems[0]).toMatch(/two amounts/);
    expect(parseBankLines('2026-11-08,E-TRF,abc').problems[0]).toMatch(/amount could not be read/);
    expect(parseBankLines('2026-11-08,E-TRF,1\nnot a date,x,1').problems[0]).toMatch(/Row 2/);
  });
});
