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

/** Cards in two columns, each keeping its own height: each goes to the shorter one, or to the side it was on
 *  (`kept`), so a form that opens moves nothing to the other side. Where each one starts, and the height of the
 *  whole. A part that is `whole` keeps the full width and starts new columns; one that shows nothing takes no place. Null while a height is
 *  not measured yet. */
export function placeCards(heights: Array<number | undefined>, whole: boolean[], gap: number, kept: Array<0 | 1 | undefined> = []): { at: Array<{ top: number; side: 0 | 1 }>; height: number } | null {
  const at: Array<{ top: number; side: 0 | 1 }> = [], col: [number, number] = [0, 0];
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i];
    if (h === undefined) return null;
    if (h === 0) { at.push({ top: Math.min(...col), side: 0 }); continue; }
    if (whole[i]) { const top = Math.max(...col); at.push({ top, side: 0 }); col[0] = col[1] = top + h + gap; continue; }
    const side = kept[i] ?? (col[1] < col[0] ? 1 : 0);
    at.push({ top: col[side], side });
    col[side] += h + gap;
  }
  return { at, height: Math.max(0, Math.max(...col) - gap) };
}
/** Which parts take the whole width: headings and sentences (`wide`), and a card alone between them. One that shows nothing (`none`) is no neighbour. */
export function wholeOnes(wide: boolean[], none: boolean[] = []): boolean[] {
  const alone = (i: number, step: 1 | -1): boolean => { let j = i + step; while (none[j]) j += step; return wide[j] ?? true; };
  return wide.map((w, i) => w || (alone(i, -1) && alone(i, 1)));
}

/** Where to scroll after the window changed its width: the same part of the page, and the end stays the end. */
export function samePlace(was: { y: number; content: number; view: number }, now: { content: number; view: number }): number {
  if (was.y <= 1 || was.content <= 0) return 0;
  const end = Math.max(0, now.content - now.view);
  return was.y >= was.content - was.view - 2 ? end : Math.min(end, Math.round((was.y / was.content) * now.content));
}

/** How far a page moves up so the field somebody types in stands clear of the keyboard. A box taller than what is left keeps its label and first
 *  lines in sight. Everything is measured on the screen; `bottom` is where the free part of the page ends. */
export function liftFor(field: { y: number; height: number }, view: { top: number; bottom: number }): number {
  return Math.max(0, Math.round(Math.min(field.y + field.height + 12 - view.bottom, field.y - view.top - 36)));
}

/** The half of an iPhone Duo that is half open where a pop-up belongs, so it never lies across the fold. The fold is the middle of the longer
 *  side. Null when the phone is flat or closed, has no hinge, or the app has only a part of the screen. */
export function foldHalf(half: boolean, win: { width: number; height: number }, screen: { width: number; height: number }): 'right' | 'bottom' | null {
  if (!half || Math.max(win.width, win.height) < Math.max(screen.width, screen.height) - 1) return null;
  return win.width > win.height ? 'right' : 'bottom';
}

/** Where a page scrolls to so an answer at `y`, `h` tall, is in sight; null when it already is. */
export const sightAt = (y: number, h: number, top: number, seen: number): number | null => (y >= top && y + h <= top + seen ? null : Math.max(0, y - 12));
