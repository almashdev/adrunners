// When and where a photo was taken, as its file says (EXIF in a JPEG). Read before the photo is drawn again, because the small
// copy we send keeps nothing of the original. Anything odd answers nothing: the photo still goes, without a time or a place.
export interface PhotoFacts { taken_at?: string; lat?: string; lng?: string }

/** "2027:01:02 14:03:11" with "-05:00", or in the phone's own time when the camera wrote no zone. */
export function photoTime(text: string | undefined, zone?: string): string | undefined {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text ?? '')
  if (!m) return undefined
  const local = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`, d = new Date(/^[+-]\d\d:\d\d$/.test(zone ?? '') ? local + zone : local)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

export function photoFacts(bytes: ArrayBuffer): PhotoFacts {
  try {
    const v = new DataView(bytes)
    if (v.getUint16(0) !== 0xffd8) return {}
    for (let at = 2; at + 10 < v.byteLength && v.getUint8(at) === 0xff; at += 2 + v.getUint16(at + 2)) {
      if (v.getUint8(at + 1) === 0xe1 && v.getUint32(at + 4) === 0x45786966) return tiff(v, at + 10)
      if (v.getUint8(at + 1) === 0xda) break
    }
  } catch { /* a cut or broken block: no facts */ }
  return {}
}
function tiff(v: DataView, base: number): PhotoFacts {
  const le = v.getUint16(base) === 0x4949
  const u16 = (o: number) => v.getUint16(base + o, le), u32 = (o: number) => v.getUint32(base + o, le)
  const dir = (o: number): Map<number, number> => new Map(Array.from({ length: Math.min(u16(o), 200) }, (_, i) => [u16(o + 2 + i * 12), o + 2 + i * 12]))
  const text = (e: number | undefined): string | undefined => {
    if (e === undefined) return undefined
    const n = Math.min(u32(e + 4), 40), from = n > 4 ? u32(e + 8) : e + 8
    return Array.from({ length: n }, (_, i) => String.fromCharCode(v.getUint8(base + from + i))).join('').replace(/\0.*$/, '')
  }
  const degrees = (e: number | undefined, minus: boolean, most: number): string | undefined => {
    if (e === undefined) return undefined
    const o = u32(e + 8), [d, m, s] = [0, 8, 16].map((i) => u32(o + i) / u32(o + i + 4)) as [number, number, number], x = (d + m / 60 + s / 3600) * (minus ? -1 : 1)
    return Number.isFinite(x) && Math.abs(x) <= most && x !== 0 ? x.toFixed(6) : undefined
  }
  const top = dir(u32(4)), exifAt = top.get(0x8769), gpsAt = top.get(0x8825), out: PhotoFacts = {}
  if (exifAt !== undefined) { const x = dir(u32(exifAt + 8)), t = photoTime(text(x.get(0x9003)), text(x.get(0x9011))); if (t) out.taken_at = t }
  if (gpsAt !== undefined) {
    const g = dir(u32(gpsAt + 8)), lat = degrees(g.get(2), text(g.get(1)) === 'S', 90), lng = degrees(g.get(4), text(g.get(3)) === 'W', 180)
    if (lat && lng) { out.lat = lat; out.lng = lng }
  }
  return out
}
