import test from 'node:test';
import assert from 'node:assert/strict';
import { DROPPED, sendWithRetry, type Sent } from './upload.ts';

const run = async (answers: Sent[]) => {
  const log: string[] = []; let n = 0;
  const r = await sendWithRetry({ post: async () => answers[n++]!, wait: async () => {}, report: (m) => log.push(m) }, 'artwork');
  return { r, n, log };
};
test('an upload is tried three times, and a refusal once', async () => {
  const good = await run([{ status: 0, json: null }, { status: 502, json: null }, { status: 200, json: { ok: true } }]);
  assert.equal(good.r.ok, true); assert.equal(good.n, 3); assert.deepEqual(good.log, []);
  const lost = await run([{ status: 0, json: null }, { status: 0, json: null }, { status: 0, json: null }]);
  assert.deepEqual([lost.r.again, lost.r.message, lost.log.length], [true, DROPPED, 1]);
  const no = await run([{ status: 415, json: { error: 'That file type is not accepted.' } }]);
  assert.deepEqual([no.r.again, no.r.message, no.n], [false, 'That file type is not accepted.', 1]);
});
