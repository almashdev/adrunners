import { expect, it } from 'vitest';
import { handoffFor, rulesAgent, type BrandChat } from '@almash/kit/chat';
import { HOLD } from '@/features/chat/topics';

const brand: BrandChat = { brand: 'AdRunners', about: 'the AdRunners assistant', facts: () => '', allowed: () => ({ cents: [], percents: [] }), tools: {}, lead: async () => ({ ok: false }), hold: HOLD };
const hold = async (text: string) => handoffFor(await rulesAgent(brand, { history: [], text })).hold;

it('REQ-103: a problem or payment question gets a fixed answer at once', async () => {
  expect(await hold('the flyers were damaged')).toMatch(/911/);
  expect(await hold('I was charged twice')).toMatch(/check the payment/);
  expect(await hold('can I speak to a manager')).toBeUndefined();
  for (const l of Object.values(HOLD)) expect(l).not.toMatch(/\$\d|@|\d{3}[- ]\d{4}/);
});
