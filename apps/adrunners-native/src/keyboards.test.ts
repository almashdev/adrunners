import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// An iPhone's number-pad has no point, so 12.50 cannot be typed on it, and no number keys have the colon of 08:00 or the dashes of a date (REQ-120).
const root = new URL('.', import.meta.url).pathname;
const code = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => ({ f, s: readFileSync(root + f, 'utf8') }));
const fields = code.flatMap(({ f, s }) => [...s.matchAll(/<Field\s+label=(?:"([^"]+)"|\{`([^`]+)`\})[\s\S]*?\/>/g)].map((m) => ({ f, label: m[1] ?? m[2]!, keys: /keyboardType="([^"]+)"/.exec(m[0])?.[1] })));
const specs = code.flatMap(({ f, s }) => [...s.matchAll(/label: (?:'([^']+)'|`([^`]+)`), kind: '(\w+)'/g)].map((m) => ({ f, label: m[1] ?? m[2]!, kind: m[3]! })));
const money = /\bdollars\b|\(\$\)/i, clock = /\d\d:\d\d|\d{4}-\d\d-\d\d/, numbers = ['number-pad', 'decimal-pad', 'numeric', 'phone-pad'];

test('an amount can be typed with its cents, and a time or a date with its colon or dashes', () => {
  assert.ok(fields.filter((x) => money.test(x.label)).length >= 4 && specs.filter((x) => money.test(x.label)).length >= 8 && fields.some((x) => clock.test(x.label)), 'the fields were not found: has the way they are written changed?');
  assert.deepEqual(fields.filter((x) => money.test(x.label) && x.keys !== 'decimal-pad'), []);
  assert.deepEqual(specs.filter((x) => money.test(x.label) && x.kind !== 'money'), []);
  assert.deepEqual(fields.filter((x) => clock.test(x.label) && numbers.includes(x.keys ?? '')), []);
  assert.deepEqual(specs.filter((x) => clock.test(x.label) && ['money', 'number'].includes(x.kind)), []);
});

test('one tap works while the keyboard is up: every list and scroller passes it on', () => {
  const scrollers = code.flatMap(({ f, s }) => [...s.matchAll(/<(?:ScrollView|FlatList(?:<T\[\]>)?)\s[\s\S]*?(?=<(?:View|Text|Fade|Enter|>)|\/>|>\{)/g)].map((m) => ({ f, tag: m[0] })));
  assert.ok(scrollers.length >= 5, `only ${scrollers.length} found`);
  assert.deepEqual(scrollers.filter((x) => !x.tag.includes('keyboardShouldPersistTaps="handled"')), []);
});
