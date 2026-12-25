import 'server-only';
import { runLive, type LivePhone } from '@almash/kit/glance';
import { GLANCE_MIN_APP, glanceView, LOOK, type GlanceFacts } from '@/features/mobile/glance-view';
import { pushSender } from '@/integrations/push';
import { rpc } from './db';

// The Lock Screen and Dynamic Island card while the app is closed (REQ-120): each minute the phones that are due, or that a
// change just touched (0114), are looked at and a card is started, changed or ended through Firebase. At most 40 a minute: a
// slow Firebase must not hold up the tick, and the rest is first in line the next minute.
export async function runGlance() {
  const sender = pushSender();
  if (!sender?.phone) return { waiting: true };
  return runLive({
    due: (limit) => rpc<LivePhone[]>('glance_due', { p_limit: limit }),
    view: async (who) => glanceView(await rpc<GlanceFacts>('glance_facts', { p_who: who })).view,
    send: (d) => sender.sendLive(d),
    done: (results) => rpc('glance_result', { p: results })
  }, { look: LOOK, minApp: GLANCE_MIN_APP }, Date.now(), 40);
}
