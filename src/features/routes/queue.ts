'use client'

// What the distributor did while the phone had no signal: photos and notes wait here, on the phone, and are sent in order
// when it is back. IndexedDB keeps them through a reload; where it is not allowed (a private window) they wait in memory.
export interface Waiting { id: string; route: string; at: number; kind: 'photo' | 'problem'; blob?: Blob; thumb?: string; fields: Record<string, string>; error?: string }
const DB = 'adrunners-routes', STORE = 'waiting', KEEP_MS = 7 * 24 * 3600_000
const memory = new Map<string, Waiting>()
/** Sent or removed: never read again, even when the phone's disk refuses to let go of the row. */
const gone = new Set<string>()

function open(): Promise<IDBDatabase | null> {
  return new Promise((done) => {
    try {
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }) }
      r.onsuccess = () => done(r.result)
      r.onerror = () => done(null)
      r.onblocked = () => done(null)
    } catch { done(null) }
  })
}
async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open()
  if (!db) return null
  return new Promise((done) => {
    try {
      const t = db.transaction(STORE, mode), r = act(t.objectStore(STORE))
      t.oncomplete = () => { db.close(); done(r.result) }
      t.onerror = () => { db.close(); done(null) }
      t.onabort = () => { db.close(); done(null) }
    } catch { db.close(); done(null) }
  })
}
/** Keeps one item. True when it is on the phone's disk (it survives a reload). */
export async function put(w: Waiting): Promise<boolean> {
  memory.set(w.id, w)
  return (await run('readwrite', (s) => s.put(w))) !== null
}
export async function drop(id: string): Promise<void> { gone.add(id); memory.delete(id); await run('readwrite', (s) => s.delete(id)) }
/** Everything waiting for these routes, oldest first. Items of another person's link stay where they are for a week. */
export async function waiting(routes: string[]): Promise<Waiting[]> {
  const stored = (await run<Waiting[]>('readonly', (s) => s.getAll() as IDBRequest<Waiting[]>)) ?? []
  for (const w of stored) if (!memory.has(w.id) && !gone.has(w.id)) memory.set(w.id, w)
  for (const w of [...memory.values()]) if (Date.now() - w.at > KEEP_MS) await drop(w.id)
  return [...memory.values()].filter((w) => routes.includes(w.route)).sort((a, b) => a.at - b.at)
}

/** The photo made small before it is sent: at most 1600 px, JPEG, drawn again so nothing of the original file goes along. */
export async function shrink(file: File): Promise<{ blob: Blob; thumb: string }> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const draw = (max: number) => {
    const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
    const x = c.getContext('2d')!
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
    return c
  }
  const blob = await new Promise<Blob | null>((done) => draw(1600).toBlob(done, 'image/jpeg', 0.78))
  const thumb = draw(200).toDataURL('image/jpeg', 0.6)
  img.close()
  if (!blob) throw new Error('no picture')
  return { blob, thumb }
}

/** Where the phone is, when it says so within a few seconds. Never blocks the work: no answer is an empty place. */
export function place(): Promise<Record<string, string>> {
  return new Promise((done) => {
    if (!('geolocation' in navigator)) return done({})
    const stop = setTimeout(() => done({}), 9000)
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(stop); done({ lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6), accuracy: String(Math.round(p.coords.accuracy)) }) },
      () => { clearTimeout(stop); done({}) }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 20_000 })
  })
}
