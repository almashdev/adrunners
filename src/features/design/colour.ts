// Colour maths for the hanger designer and the campaign page: which text colour reads on which background (WCAG).
export const INK = '#14181C', WHITE = '#FFFFFF', PAPER = '#FFFFFF';
export const isColour = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
export const contrast = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };
/** Black or white, whichever reads better on this colour. */
export const onColour = (bg: string): string => (contrast(WHITE, bg) >= contrast(INK, bg) ? WHITE : INK);
/** The brand colour as a text colour on paper, or ink when it is too pale to read. */
export const readable = (c: string, bg = PAPER): string => (contrast(c, bg) >= 4.5 ? c : onColour(bg));
