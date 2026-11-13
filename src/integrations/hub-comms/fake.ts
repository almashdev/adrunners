import type { HubComms, TextOut, TextResult } from './index';

// The fake gateway for the local stack and the tests: a fixed test number and every text taken.
export class FakeHubComms implements HubComms {
  sent: TextOut[] = [];
  async line() { return '+1 555 0100'; }
  async text(t: TextOut): Promise<TextResult> { this.sent.push(t); return { ok: true, providerId: `fake-text-${t.id}` }; }
}
