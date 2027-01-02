// A postal code and place names as the website shows them (src/features/forms/AddressFill.tsx on the site). Pure, tested in address.test.ts.
/** "l5b3c1" as people write it: "L5B 3C1". Anything else stays as typed. */
export const tidyPostal = (v: string) => { const s = v.replace(/[\s-]/g, '').toUpperCase(); return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(s) ? `${s.slice(0, 3)} ${s.slice(3)}` : v; };
/** The part that is sent to ask for the town: the first three characters, never the whole code. Empty while it is not one. */
export const postalArea = (v: string) => { const s = v.trim().slice(0, 3).toUpperCase(); return /^[A-Z]\d[A-Z]$/.test(s) ? s : ''; };
/** What to ask the site while a place is typed: nothing for one letter, or for a name that was just picked. */
export const placeAsk = (v: string, picked: string) => { const s = v.trim(); return s.length < 2 || s === picked ? '' : s; };
