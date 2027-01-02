import { useEffect, useRef, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { randomUUID } from 'expo-crypto';
import { bugReportFinisher, sendBugForm } from '@almash/kit/native-app/BugReport';
import { appSender, createAppUploads, type AppUploads } from '@almash/kit/native-app/uploads';
import { Refused, type Sender } from '@almash/kit/uploads';
import { BRAND } from './brand';
import { onAuthChanged } from './nav';
import type { Picked } from './screens/account/native';
import { getStaffToken, staffApi } from './screens/staff/session';
import { api, API_BASE, BUILD, getToken } from './session';

// Files sent behind the person (kit uploads, REQ-112). One queue for the phone: an advertiser and a staff member may both be signed
// in on it, so each file belongs to a side and leaves with that side's sign-out.
type Side = 'member' | 'staff';
const SIDE: Record<string, Side> = { artwork: 'member', staffArtwork: 'staff', areaMap: 'staff', runPhoto: 'staff', routeMap: 'staff', receipt: 'staff', staffPagePicture: 'staff', pagePicture: 'member', 'bug-shot': 'staff' };
type Who = { phone: string } & Partial<Record<Side, string>>;
const KEPT = `${FileSystem.documentDirectory}uploads-who.json`;   // this phone's own id, and whose files wait on it (ids only)
let kept: Promise<Who> | null = null;
const keep = (w: Who) => FileSystem.writeAsStringAsync(KEPT, JSON.stringify(w)).catch(() => {});
const who = () => (kept ??= FileSystem.readAsStringAsync(KEPT).then((v) => JSON.parse(v) as Who).catch(async () => { const w: Who = { phone: `phone-${randomUUID()}` }; await keep(w); return w; }));

/** Signed out: what this person was still sending goes, on the phone too. */
export async function dropFiles(side: Side, before = Infinity): Promise<void> {
  const w = await who();
  sure[side] = undefined;
  if (uploads.user === null) await uploads.setUser(w.phone);   // what an earlier visit left is read first
  for (const x of [...uploads.jobs].filter((j) => SIDE[j.sender] === side && j.born < before)) uploads.remove(x.id);
  if (side === 'staff') for (const f of [...uploads.finishes].filter((x) => x.born < before)) uploads.clear(f.group);   // a report that waits is staff's
  delete w[side]; await keep(w);
}
/** The token files go out with, once it is known to be the token of the person who picked them. A session that ended waits for the
 *  same person; another person signing in clears the files first. */
const AGAIN = 'Sign in again, then press Retry.';
const sure: Partial<Record<Side, string>> = {}, since: Partial<Record<Side, number>> = {};
const tokenOf = (side: Side) => async (): Promise<string | null> => {
  const token = await (side === 'staff' ? getStaffToken() : getToken());
  if (!token) throw new Refused(AGAIN);
  if (sure[side] !== token) {
    const me = await (side === 'staff' ? staffApi.me() : api.me());
    if (!me.ok) throw me.code === 'auth' ? new Refused(AGAIN) : new Error(me.code);
    const w = await who();
    if (w[side] && w[side] !== me.data.id) await dropFiles(side, since[side]);
    w[side] = me.data.id; await keep(w);
    sure[side] = token;
  }
  return token;
};

const headers = () => ({ [BRAND.buildHeader]: String(BUILD) });
// the file's own name goes with it: it is the label on the slot booking
const named = (send: Sender): Sender => (job, ctx) => send({ ...job, args: { ...job.args, label: job.name } }, ctx);
const BUG = `${API_BASE}/staff/ops/bug-report-form`;
const sendReport = bugReportFinisher(sendBugForm(BUG, tokenOf('staff'), headers));
const n = (c: number) => `${c} file${c === 1 ? '' : 's'}`;
export const uploads: AppUploads = createAppUploads({
  senders: {
    artwork: named(appSender({ url: `${API_BASE}/artwork`, getToken: tokenOf('member'), headers })),
    staffArtwork: named(appSender({ url: `${API_BASE}/staff/ops/artwork`, getToken: tokenOf('staff'), headers })),
    areaMap: appSender({ url: `${API_BASE}/staff/ops/area-map`, getToken: tokenOf('staff'), headers }),
    routeMap: appSender({ url: `${API_BASE}/staff/ops/route-map`, getToken: tokenOf('staff'), headers }),
    receipt: appSender({ url: `${API_BASE}/staff/ops/expense-receipt`, getToken: tokenOf('staff'), headers }),
    // the holder of a private link is not signed in: the link is the key, and the file is never kept for a later visit
    pagePicture: appSender({ url: (a) => `${API_BASE}/results/${a.token}/picture`, getToken: async () => null, headers }),
    staffPagePicture: appSender({ url: (a) => `${API_BASE}/staff/results/${a.id}/picture`, getToken: tokenOf('staff'), headers }),
    runPhoto: appSender({ url: `${API_BASE}/staff/ops/run-photo`, getToken: tokenOf('staff'), headers }),
    'bug-shot': appSender({ url: BUG, getToken: tokenOf('staff'), headers, field: 'shot' })
  },
  finishers: { 'bug-report': async (args, shots, ctx) => {
    // whose token it is comes first: a report of the person before is gone by then, and is never sent as somebody else's
    await tokenOf('staff')().catch(() => { throw new Error('signed out'); });
    if (uploads.finishes.some((f) => f.id === ctx.key)) await sendReport(args, shots, ctx);
  } },
  words: { photo: (i) => `file ${i}`, tray: (c) => `Sending ${n(c)}`, allSent: (c) => `${n(c)} sent.`, big: (mb) => `The file is larger than ${mb} MB.` }
});
// a new sign-in: another person's files go, the same person's carry on
onAuthChanged(() => {
  for (const side of ['member', 'staff'] as const) void (async () => {
    const token = await (side === 'staff' ? getStaffToken() : getToken());
    if (!token || token === sure[side]) return;
    since[side] = Date.now();
    await tokenOf(side)();
    for (const j of uploads.jobs) if (SIDE[j.sender] === side && j.error === AGAIN) uploads.retry(j.id);
    uploads.wake();
  })().catch(() => {});
});

/** The app's own copy of a picked file: the picker's is in a cache the phone may empty. A full phone sends the picker's. */
async function own(f: Picked): Promise<string> {
  const dir = `${FileSystem.documentDirectory}uploads/`, to = `${dir}p${randomUUID()}.bin`;
  try { await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {}); await FileSystem.copyAsync({ from: f.uri, to }); return to; } catch { return f.uri; }
}
/** Files their route stores for good, as they are (print needs every pixel). Answers a problem in plain words, or null. */
export async function sendFiles(files: Picked[], o: { group: string; sender: string; args: Record<string, string>; mb: number; /** false: held for this visit only */ keep?: boolean }): Promise<string | null> {
  for (const f of files) {
    const i = await FileSystem.getInfoAsync(f.uri).catch(() => null), size = i?.exists ? i.size : f.size ?? 1;
    const uri = await own(f);
    if (uploads.add({ group: o.group, file: { uri, type: f.type, size, name: f.name }, name: f.name, sender: o.sender, args: o.args, shrink: false, keep: o.keep, alone: true, limit: { bytes: o.mb * 1024 * 1024 } }) === null) return uploads.words.signIn;
  }
  return null;
}

/** Who the queue belongs to: this phone, until someone signs out. */
export function usePhone(): string | undefined {
  const [id, setId] = useState<string>();
  useEffect(() => { void who().then((w) => setId(w.phone)); }, []);
  return id;
}
/** Runs when the files of this group have arrived: read the screen again. */
export function useSaved(group: string, load: () => void): void {
  const fn = useRef(load);
  useEffect(() => { fn.current = load; });
  useEffect(() => uploads.onSaved((g) => { if (g === group) fn.current(); }), [group]);
}
