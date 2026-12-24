// The rules of the app's layout without React (layout-logic.test.ts): how wide a screen's own part of the window is, columns, the fold.
export type Cls = 'compact' | 'medium' | 'expanded';
/** What a page may use of the window. `room` is the window less a list beside it, `width` also less the side bar and both safe areas. */
export function pageSize(room: number, width: number): { cls: Cls; columns: 1 | 2; max: number | undefined } {
  const cls: Cls = room >= 1100 ? 'expanded' : width >= 600 ? 'medium' : 'compact';
  return { cls, columns: width >= 720 ? 2 : 1, max: cls === 'compact' ? undefined : cls === 'medium' ? 760 : 1080 };
}
/** From here a list and the record picked from it stand beside each other. */
export const PANES_AT = 760;
export const listWidth = (width: number): number => Math.round(Math.min(400, Math.max(300, width * 0.4)));

/** Cards in two columns, each keeping its own height, out of a row that wraps: how far each card moves up to close the gap over it, and
 *  the height of the whole. A part that is `whole` keeps the full width and starts new columns. Null while a height is not measured yet. */
export function tighten(heights: Array<number | undefined>, whole: boolean[], gap: number): { up: number[]; height: number } | null {
  const up: number[] = [];
  let natural = 0, real = 0, col = [0, 0], line = 0, n = 0;
  const close = () => { if (!n) return; natural += line + gap; real += Math.max(...col); col = [0, 0]; line = 0; n = 0; };
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i];
    if (h === undefined) return null;
    if (whole[i]) { close(); up.push(real - natural); natural += h + gap; real += h + gap; continue; }
    const k = n % 2;
    if (k === 0 && n) { natural += line + gap; line = 0; }
    up.push(real + col[k]! - natural);
    col[k]! += h + gap; line = Math.max(line, h); n++;
  }
  close();
  return { up, height: Math.max(0, real - gap) };
}
/** Which parts take the whole width: headings and sentences (`wide`), and a card alone between them. */
export const wholeOnes = (wide: boolean[]): boolean[] => wide.map((w, i) => w || ((wide[i - 1] ?? true) && (wide[i + 1] ?? true)));

/** Where to scroll after the window changed its width: the same part of the page, and the end stays the end. */
export function samePlace(was: { y: number; content: number; view: number }, now: { content: number; view: number }): number {
  if (was.y <= 1 || was.content <= 0) return 0;
  const end = Math.max(0, now.content - now.view);
  return was.y >= was.content - was.view - 2 ? end : Math.min(end, Math.round((was.y / was.content) * now.content));
}

/** The half of an iPhone Duo that is half open where a pop-up belongs, so it never lies across the fold. The fold is the middle of the longer
 *  side. Null when the phone is flat or closed, has no hinge, or the app has only a part of the screen. */
export function foldHalf(half: boolean, win: { width: number; height: number }, screen: { width: number; height: number }): 'right' | 'bottom' | null {
  if (!half || Math.max(win.width, win.height) < Math.max(screen.width, screen.height) - 1) return null;
  return win.width > win.height ? 'right' : 'bottom';
}
