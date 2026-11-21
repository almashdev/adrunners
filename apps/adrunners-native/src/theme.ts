// AdRunners' design tokens for the app, the same values as the site's src/app/globals.css (logo blue, its AA-safe dark
// shades, cream; motion 120, 200 and 240 ms with ease-in-out; alpha borders; 44 pt targets). Dark mode shows depth with
// lighter surfaces, not shadows.
export const light = { ink: '#1872AD', ink2: '#125C8C', onInk: '#FFFFFF', bg: '#F5F3EE', card: '#FFFFFF', surface: '#E6F3FA', text: '#0D0D0D', text2: '#5B5650', line: 'rgba(13,13,13,0.12)', accent: '#2B92D9', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D' };
export const dark: typeof light = { ink: '#71C0F0', ink2: '#9AD3F5', onInk: '#0D0D0D', bg: '#0F1519', card: '#172027', surface: '#1F2C35', text: '#ECF2F5', text2: '#A9B8C0', line: 'rgba(236,242,245,0.14)', accent: '#2B92D9', ok: '#6FCF9F', warn: '#F0A060', bad: '#FF8A80' };
export type Colors = typeof light;
export const motion = { t1: 120, t2: 200, t3: 240, stagger: 40 } as const;
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
export const radius = { outer: 16, pad: 6, get inner() { return this.outer - this.pad; } };
export const HIT = 44;
/** Text sizes; inputs are 16 or more so iOS never zooms. */
export const type = { small: 13, body: 16, input: 16, h2: 20, h1: 26 } as const;
