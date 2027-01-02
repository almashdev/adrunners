import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeAsk, postalArea, tidyPostal } from './address.ts';

test('a postal code is written with its space, and other words stay', () => {
  assert.equal(tidyPostal('l5b3c1'), 'L5B 3C1');
  assert.equal(tidyPostal('L5B-3C1 '), 'L5B 3C1');
  assert.equal(tidyPostal('L5B 3'), 'L5B 3');
});
test('only the postal area is asked for, never the whole code', () => {
  assert.equal(postalArea('l5b 3c1'), 'L5B');
  assert.equal(postalArea('L5'), '');
  assert.equal(postalArea('12345'), '');
});
test('a picked name asks nothing again', () => {
  assert.equal(placeAsk('M', ''), '');
  assert.equal(placeAsk('Missi', ''), 'Missi');
  assert.equal(placeAsk('Mississauga', 'Mississauga'), '');
});
