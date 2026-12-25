import { describe, expect, it } from 'vitest'
import { DROPPED, OFFLINE, sendUploadWith, type UploadIo } from '@/features/uploads/send-file'

const io = (answers: Array<{ status: number; json?: unknown }>, online = true) => {
  const log: string[] = [], sent: number[] = []
  const x: UploadIo = {
    post: async () => { const a = answers[sent.length]!; sent.push(a.status); return { status: a.status, json: a.json ?? null } },
    online: () => online, wait: async () => undefined, report: (m) => void log.push(m)
  }
  return { x, log, sent }
}
const run = (x: UploadIo) => sendUploadWith(x, '/api/artwork', new FormData(), 'artwork')

describe('uploads that retry', () => {
  it('tries again after a dropped connection and a server fault', async () => {
    const t = io([{ status: 0 }, { status: 503 }, { status: 200, json: { ok: true } }])
    expect(await run(t.x)).toMatchObject({ ok: true, retried: true })
    expect(t.sent).toEqual([0, 503, 200])
    expect(t.log).toEqual([])
  })
  it('gives up after three tries, says why and logs one line', async () => {
    const t = io([{ status: 0 }, { status: 0 }, { status: 0 }])
    expect(await run(t.x)).toMatchObject({ ok: false, again: true, message: DROPPED })
    expect(t.log).toEqual(['upload failed: Load failed; artwork, 3 tries'])
  })
  it('keeps the server words after three faults', async () => {
    const no = { status: 503, json: { ok: false, message: 'File upload is not available right now.' } }
    const t = io([no, no, no])
    expect(await run(t.x)).toMatchObject({ again: true, message: 'File upload is not available right now.' })
    expect(t.log).toEqual(['upload failed: artwork, server 503, 3 tries'])
  })
  it('shows a refusal as it is and does not send again', async () => {
    const t = io([{ status: 415, json: { ok: false, message: 'That file type is not accepted.' } }])
    expect(await run(t.x)).toMatchObject({ ok: false, again: false, retried: false, message: 'That file type is not accepted.' })
    expect(t.sent).toEqual([415])
  })
  it('sends nothing while offline', async () => {
    const t = io([], false)
    expect(await run(t.x)).toMatchObject({ ok: false, again: true, message: OFFLINE })
    expect(t.sent).toEqual([])
  })
})
