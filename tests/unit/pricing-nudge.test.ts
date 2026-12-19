import { test } from 'vitest';
import assert from 'node:assert/strict';
import { printNudge, type RateCard } from '@/lib/pricing';

// A rate card in dollars: 4x9 at 7.5 cents, a 10 percent break from 5000 and 20 percent from 10000.
const card: RateCard = { print_base: { '4x9': 0.075 }, color_mult: { 'Full Colour': 1 }, sides_mult: { 'Double Sided': 1 }, paper_add: { Standard: 0 }, qty_breaks: [[5000, 0.9], [10000, 0.8]],
  freq_mult: {}, area_mult: {}, dist_base: 0.08, bundle_discount: 0.1, qty_min: 500, qty_max: 25000, qty_step: 500 };
const cfg = { tab: 'Printing' as const, size: '4x9', color: 'Full Colour', sides: 'Double Sided', paper: 'Standard' };

test('REQ-103: 4500 flyers: add 500 and the 5,000 volume price applies at no extra cost; 4000 costs more, 4600 is not a step of 500 so it rounds to the quantity asked', () => {
  const n = printNudge(card, { ...cfg, printQuantity: 4500 });
  assert.equal(n?.addQty, 500);
  assert.match(n!.text, /Add 500 more and the 5,000 volume price applies, at no extra cost\. Each costs about 6\.8 cents instead of 7\.5 cents\./);
  assert.equal(n!.button, 'Add 500');
  assert.match(printNudge(card, { ...cfg, printQuantity: 4000 })!.text, /for \$38 more in total/);
  assert.match(printNudge(card, { ...cfg, printQuantity: 4900 })!.text, /Add 100 more and the 5,000 volume price applies, and the total is \$30 lower/);
});
test('REQ-103: on the Bundle tab the words speak of the printing, not the total', () => {
  const t = printNudge(card, { ...cfg, tab: 'Bundle Both', printQuantity: 4000 })!.text;
  assert.match(t, /for \$38 more for the printing/);
  assert.match(printNudge(card, { ...cfg, tab: 'Bundle Both', printQuantity: 4900 })!.text, /and the printing is \$30 lower/);
});
test('REQ-103: no nudge when far from the next break, past the last break, or for distribution only', () => {
  assert.equal(printNudge(card, { ...cfg, printQuantity: 1000 }), null);
  assert.equal(printNudge(card, { ...cfg, printQuantity: 12000 }), null);
  assert.equal(printNudge(card, { tab: 'Distribution', distQuantity: 4500 }), null);
});
