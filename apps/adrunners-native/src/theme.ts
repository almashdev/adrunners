import type { BrandTheme } from '@almash/kit/native-app/theme';

// AdRunners' tokens for the app, the same values as the site's src/app/globals.css (logo blue, its AA-safe dark shades,
// cream). Motion, spacing, type and reduced motion come from the kit.
export const adrunnersTheme: BrandTheme = {
  name: 'AdRunners',
  light: { ink: '#1872AD', ink2: '#125C8C', onInk: '#FFFFFF', bg: '#F5F3EE', card: '#FFFFFF', surface: '#E6F3FA', text: '#0D0D0D', text2: '#5B5650', line: 'rgba(13,13,13,0.12)', accent: '#2B92D9', accentInk: '#0D0D0D', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D' },
  dark: { ink: '#71C0F0', ink2: '#9AD3F5', onInk: '#0D0D0D', bg: '#0F1519', card: '#172027', surface: '#1F2C35', text: '#ECF2F5', text2: '#A9B8C0', line: 'rgba(236,242,245,0.14)', accent: '#2B92D9', accentInk: '#0D0D0D', ok: '#6FCF9F', warn: '#F0A060', bad: '#FF8A80' }
};
export { HIT, motion, radius, space, type } from '@almash/kit/native-app/theme';
