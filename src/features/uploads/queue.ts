'use client'

import { bugReportFinisher, bugShotSender } from '@almash/kit/bug-report/queue'
import { createUploads, formSender, Refused, type Sender, type Words } from '@almash/kit/uploads'
import { shrink } from '@/features/results/client'

// Files sent behind the person (kit uploads, REQ-112). Two queues, because an advertiser and a staff member may use one browser
// side by side. Groups hold ids only. Every Sign out goes through SignOutForm, which empties them.
const s = (n: number) => `${n} file${n === 1 ? '' : 's'}`
export const FILE_WORDS: Partial<Words> = {
  choose: 'Choose files', type: 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.', photo: (n) => `file ${n}`,
  tray: (n) => `Sending ${s(n)}`, allSent: (n) => `${s(n)} sent.`, big: (mb) => `The file is larger than ${mb} MB.`,
}
export const ARTWORK_ACCEPT = 'image/png,image/jpeg,application/pdf'
/** The most artwork files in one pick: a slot booking holds this many (setting artwork_max_files). */
export const ARTWORK_MOST = 10

const form = formSender('/api/artwork')
/** The file's own name goes with it: it is the label staff and the advertiser see on the slot booking. */
const artwork: Sender = (job, ctx) => form({ ...job, args: { ...job.args, label: job.name } }, ctx)
const pageForm = formSender('/api/results/picture')
/** A campaign page's logo or photo: made smaller first (a logo that is a PNG stays one). */
const pagePicture: Sender = async (job, ctx) => {
  const logo = job.args.which === 'logo'
  let file: Blob
  try { file = await shrink(job.file as unknown as File, logo ? 800 : 1800, logo) } catch { throw new Refused('That picture could not be read. Pick a PNG or JPEG.') }
  return pageForm({ ...job, file }, ctx)
}
/** The holder of a private link, who has no sign-in: its own queue, memory only, so the link is never written to the device. */
export const linkUploads = createUploads({ name: 'adrunners-link', senders: { pagePicture }, words: FILE_WORDS })
export const uploads = createUploads({ name: 'adrunners-account', senders: { artwork }, words: FILE_WORDS })
export const staffUploads = createUploads({ name: 'adrunners-staff', senders: { artwork, areaMap: formSender('/api/area-map'), runPhoto: formSender('/api/run-photo'), routeMap: formSender('/api/route-map'), receipt: formSender('/api/expense-receipt'), pagePicture, 'bug-shot': bugShotSender() }, finishers: { 'bug-report': bugReportFinisher() }, words: FILE_WORDS })
