'use client'

import { sendUpload } from '@/features/uploads/send-file'
import type { Results } from './model'

// One way for the results section and the page editor to talk to the server: the holder of the private link, or staff.
export type OwnerRef = { token: string } | { booking: string }
export interface Answer { ok: boolean; message: string; data?: Results | null }
const LOST: Answer = { ok: false, message: 'We could not reach the site. Check your connection and try again.' }

export async function change(who: OwnerRef, act: string, p: Record<string, unknown> = {}): Promise<Answer> {
  try {
    const r = await fetch('/api/results', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...who, do: act, p }) })
    return ((await r.json().catch(() => null)) as Answer | null) ?? { ok: false, message: 'That did not save. Try again in a moment.' }
  } catch { return LOST }
}

/** A picture made ready in the browser: turned the right way up, no wider than needed, PNG kept for logos. */
export async function shrink(file: File, max: number, keepPng: boolean): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k))
  const x = c.getContext('2d')!, png = keepPng && file.type === 'image/png'
  if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height) }
  x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), png ? 'image/png' : 'image/jpeg', 0.88))
}

export async function sendPicture(who: OwnerRef, which: 'logo' | 'photo', file: File | null, onProgress?: (pct: number) => void): Promise<Answer & { again?: boolean }> {
  const f = new FormData()
  for (const [k, v] of Object.entries(who)) f.set(k, v)
  f.set('which', which)
  if (file) { try { f.set('file', await shrink(file, which === 'logo' ? 800 : 1800, which === 'logo'), which) } catch { return { ok: false, message: 'That picture could not be read. Pick a PNG or JPEG.' } } }
  const a = await sendUpload('/api/results/picture', f, 'page picture', onProgress)
  return { ...(a.data as Answer | undefined), ok: a.ok, message: a.message, again: a.again }
}
