import { describe, expect, it } from 'vitest';
import { readTransfer } from '../../src/features/mobile/account-input.ts';
import { transferWords } from '../../src/features/pay/transfer-words.ts';

describe('I sent an e-Transfer', () => {
  it('reads an amount typed in dollars and an optional reference', () => {
    expect(readTransfer({ amount: '$1,130.50', bank_reference: ' CAb12 ' })).toEqual({ amount: '1130.50', bankReference: 'CAb12' });
    expect(readTransfer({ amount: '113' })).toEqual({ amount: '113', bankReference: '' });
    for (const amount of ['', '0', '-5', '1.234', 'lots', 113]) expect(readTransfer({ amount })).toBeNull();
  });
  it('says that we look for it, or that we did not find it, and nothing once it is settled', () => {
    const at = '2026-12-01T15:00:00Z';
    expect(transferWords({ status: 'waiting', amount_cents: 11300, at })).toMatchObject({ waiting: true, message: expect.stringContaining('$113.00') });
    expect(transferWords({ status: 'not_found', amount_cents: 11300, at })?.waiting).toBe(false);
    expect(transferWords({ status: 'confirmed', amount_cents: 11300, at })).toBeNull();
    expect(transferWords(null)).toBeNull();
  });
});
