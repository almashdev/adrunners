import 'server-only';
import { MAX_SHOTS, MAX_SHOT_BYTES } from '@almash/kit/bug-report';
import { createBugReportRoute } from '@almash/kit/bug-report/route';
import type { Rpc } from '@almash/kit/uploads/server';
import { storage } from '@/integrations/storage';
import type { FnName } from '@/lib/db/types';
import { SITE_DOMAIN } from '@/lib/domain';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { DbFailure, Refusal, rpc } from './db';
import { readForm } from './request';

/** A bug report, or one of its pictures ahead of it, from the website or the phone app (kit bug-report, REQ-112). Pictures are private,
 *  under bug-reports/<report>/; the database checks the person, the report and the 20 a day limit. The caller checked the session. */
export async function saveBugReport(req: Request, staffId: string): Promise<Response> {
  const form = await readForm(req, MAX_SHOTS * MAX_SHOT_BYTES + 1_000_000);
  const stored: string[] = [];   // by this request: they go again when the report is not saved
  const post = createBugReportRoute({
    staff: async () => ({ id: staffId }), origin: `https://${req.headers.get('host') ?? SITE_DOMAIN}`, portals: ['staff'], schema: SCHEMA_MARKER,
    put: async (path, bytes, mime) => {
      const s = await storage(); if (!s) throw new Error('no storage');
      // a picture sent again after a lost answer has the same place
      await s.put(path, bytes, mime).catch((e: { code?: string }) => { if (e.code !== 'EEXIST') throw e; });
      stored.push(path);
    },
    create: async (who, report) => {
      try { return { ok: true, number: (await rpc<{ number: string }>('bug_report_create', { p_by: who.id, p: report })).number }; }
      catch (e) {
        const s = await storage(); await Promise.all(stored.map((p) => s?.delete(p).catch(() => undefined)));
        if (e instanceof Refusal) return { ok: false, message: e.message };
        // an answer, not a fault: a report that waits must not be sent again and again
        if (e instanceof DbFailure && e.code === '54000') return { ok: false, message: 'That is 20 bug reports today: an Admin will look at them first.' };
        if (e instanceof DbFailure && e.code === '22023') return { ok: false, message: 'The report could not be read. Write it again in at least 30 characters.' };
        throw e;
      }
    },
    rpc: (<T,>(fn: string, args: Record<string, unknown>) => rpc<T>(fn as FnName, args)) as Rpc,
    room: (who) => rpc<boolean>('rate_check', { p_key: `bug-shot:${who.id}`, p_max: 60, p_window: '1 hour' }).catch(() => false)
  });
  // the form was read with a size limit: the kit reads that copy
  return post(Object.assign(new Request(req.url, { headers: req.headers }), { formData: async () => { if (!form) throw new Error('no form'); return form; } }));
}
