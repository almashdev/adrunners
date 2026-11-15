/** Width and height of a PNG or a JPEG, read from the file's own bytes; null for anything else (a PDF has no pixel size). */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { width: v.getUint32(16), height: v.getUint32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1]!;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = (b[i + 2]! << 8) | b[i + 3]!;
      // start of frame (baseline, progressive and the rest), never the huffman (c4), arithmetic (cc) or jpg (c8) markers
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! };
      if (len < 2) return null;
      i += 2 + len;
    }
  }
  return null;
}

/** The refusal for an image below the print size, naming the exact size needed (either way up); null when it is big enough. */
export function tooSmall(size: { width: number; height: number } | null, minShort: number, minLong: number): string | null {
  if (!size || minShort <= 0 || minLong <= 0) return null;
  const short = Math.min(size.width, size.height), long = Math.max(size.width, size.height);
  if (short >= minShort && long >= minLong) return null;
  return `This image is ${size.width} by ${size.height} pixels. Print needs at least ${minShort} by ${minLong} pixels (either way up). Upload a larger file or a PDF.`;
}
