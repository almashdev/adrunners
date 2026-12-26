'use client'

import { bugReportFinisher, bugShotSender } from '@almash/kit/bug-report/queue'
import { createUploads, formSender, type Sender, type Words } from '@almash/kit/uploads'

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
export const uploads = createUploads({ name: 'adrunners-account', senders: { artwork }, words: FILE_WORDS })
export const staffUploads = createUploads({ name: 'adrunners-staff', senders: { artwork, areaMap: formSender('/api/area-map'), runPhoto: formSender('/api/run-photo'), 'bug-shot': bugShotSender() }, finishers: { 'bug-report': bugReportFinisher() }, words: FILE_WORDS })
