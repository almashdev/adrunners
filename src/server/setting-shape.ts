/** Does a new list or object setting have the form of the old one? A list item must match one of the old items; an object keeps
 *  known names only, with the same kinds of values. Stops a typo in a price tier from reaching the quote. */
export function sameShape(was: unknown, now: unknown): boolean {
  if (Array.isArray(was)) {
    if (!Array.isArray(now)) return false
    const tuple = was.length > 0 && was.every((x) => typeof x === 'number')
    if (tuple && now.length !== was.length) return false
    return now.length > 0 && now.every((n) => was.some((w) => sameShape(w, n)))
  }
  if (was !== null && typeof was === 'object') {
    if (now === null || typeof now !== 'object' || Array.isArray(now)) return false
    const a = was as Record<string, unknown>, b = now as Record<string, unknown>
    return Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((k) => Object.hasOwn(a, k) && sameShape(a[k], b[k]))
  }
  return typeof was === typeof now && (typeof now !== 'number' || (Number.isFinite(now) && now >= 0))
}
