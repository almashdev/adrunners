import 'server-only';

/** A picture drawn again by the server: turned the right way up, no larger than `max` on a side, and without the place, camera
 *  and other data a phone hides in it. A picture with see-through parts stays a PNG, any other becomes a JPEG. The work runs
 *  outside the main thread. Null when it cannot be read or is too large to open. */
export async function cleanPicture(bytes: Uint8Array, max: number): Promise<{ bytes: Uint8Array; ext: 'png' | 'jpg' } | null> {
  try {
    const { default: sharp } = await import('sharp');
    const open = sharp(bytes, { limitInputPixels: 60_000_000, sequentialRead: true, failOn: 'error' }).timeout({ seconds: 20 });
    const clear = (await open.metadata()).hasAlpha && !(await sharp(bytes, { limitInputPixels: 60_000_000 }).timeout({ seconds: 20 }).stats()).isOpaque;
    const out = open.rotate().resize(max, max, { fit: 'inside', withoutEnlargement: true });
    return clear ? { bytes: new Uint8Array(await out.png().toBuffer()), ext: 'png' } : { bytes: new Uint8Array(await out.flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer()), ext: 'jpg' };
  } catch { return null; }
}
