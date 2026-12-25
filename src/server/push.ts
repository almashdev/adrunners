import 'server-only';
import { phoneAlertsRefused } from '@almash/kit/push';
import { pushSender, type AlertDue } from '@/integrations/push';
import { rpc } from './db';

// Alerts leave from the minute tick: up to 50 that are due, each to its phone (Firebase) or its browser (web push), the
// outcomes recorded: a removed app or a browser that ended its subscription is forgotten. A way out without its key takes
// nothing, so those alerts wait (docs/apps/publish.md, docs/changes/0110_web_push_step_up.md).
export async function runPush(): Promise<{ sent: number; waiting?: boolean }> {
  const sender = pushSender();
  if (!sender) return { sent: 0, waiting: true };
  const due = await rpc<{ rows: Array<AlertDue & { id: number }> }>('push_due', { p: { limit: 50, phone: sender.phone, web: sender.web } });
  const results: Array<Record<string, unknown>> = [];
  for (const d of due.rows) results.push({ id: d.id, ...(await sender.send(d)) });
  if (results.length) await rpc('push_result', { p: { results } });
  // said also on a minute with nothing due: the failed job tells the Admins through self-healing until an alert goes through
  const why = phoneAlertsRefused();
  if (why) throw new Error(why);
  return { sent: results.filter((r) => r.outcome === 'sent').length };
}
