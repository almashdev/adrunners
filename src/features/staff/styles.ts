// Button and field styles of the staff pages. They live outside Act.tsx because that file is 'use client': a server page that
// imports a plain string from a client file gets a reference, not the string, and the class silently goes missing.
export const sbtn = 'inline-flex min-h-[44px] lg:min-h-[40px] items-center justify-center rounded-lg bg-brand-dark px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
export const sbtn2 = 'inline-flex min-h-[44px] lg:min-h-[40px] items-center justify-center rounded-lg border border-border bg-white px-4 text-sm font-semibold text-black transition-colors hover:border-mid disabled:opacity-60'
export const sinput = 'min-h-[40px] w-full rounded-lg border border-mid/50 bg-white px-3 text-base text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'
/** One view or filter out of a few, as a pill: the look of a choice on the site's forms and in the app (Chip). */
export const spick = (on: boolean) => `inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold ${on ? 'border-brand-dark bg-brand-light text-brand-deep' : 'border-border bg-white text-black hover:border-mid'}`
