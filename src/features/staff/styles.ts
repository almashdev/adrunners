// Button and field styles of the staff pages. They live outside Act.tsx because that file is 'use client': a server page that
// imports a plain string from a client file gets a reference, not the string, and the class silently goes missing.
export const sbtn = 'inline-flex min-h-[40px] items-center justify-center rounded-lg bg-brand-dark px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60'
export const sbtn2 = 'inline-flex min-h-[40px] items-center justify-center rounded-lg border border-border bg-white px-4 text-sm font-semibold text-black transition-colors hover:border-mid disabled:opacity-60'
export const sinput = 'min-h-[40px] w-full rounded-lg border border-mid/50 bg-white px-3 text-base text-black focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15'
