import { Platform } from 'react-native';
import type { BrandTheme } from '@almash/kit/native-app/theme';

// AdRunners' tokens for the app, the same values as the site's src/app/globals.css (logo blue, its AA-safe dark shades,
// cream). Motion, spacing and reduced motion come from the kit.
export const adrunnersTheme: BrandTheme = {
  name: 'AdRunners',
  light: { ink: '#1872AD', ink2: '#125C8C', onInk: '#FFFFFF', bg: '#F5F3EE', card: '#FFFFFF', surface: '#E6F3FA', text: '#0D0D0D', text2: '#5B5650', line: 'rgba(13,13,13,0.12)', accent: '#2B92D9', accentInk: '#0D0D0D', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D' },
  dark: { ink: '#71C0F0', ink2: '#9AD3F5', onInk: '#0D0D0D', bg: '#0F1519', card: '#172027', surface: '#1F2C35', text: '#ECF2F5', text2: '#A9B8C0', line: 'rgba(236,242,245,0.14)', accent: '#2B92D9', accentInk: '#0D0D0D', ok: '#6FCF9F', warn: '#F0A060', bad: '#FF8A80' }
};
export { HIT, motion, space } from '@almash/kit/native-app/theme';
/** Outer corners 16; what sits inside a card with `pad` around it takes the smaller corner. */
export const radius = { outer: 16, pad: 6, inner: 10, pill: 999 } as const;
/** Text sizes. Inputs are 16 or more so iOS never zooms. */
export const type = { tiny: 11, small: 13, body: 16, input: 16, h3: 17, h2: 20, h1: 28, display: 36, hero: 52 } as const;
/** The site's heading face (Plus Jakarta Sans, SIL Open Font License), built into the app by the expo-font plugin. The file is
 *  named after its PostScript name, so iOS and Android find it under one name. Body text is the phone's own font. */
export const font = { bold: 'PlusJakartaSans-Bold', heavy: 'PlusJakartaSans-ExtraBold' } as const;
/** The brand's near black (the site's --black) and the logo blue, for the dark panels in both colour schemes. */
export const brandInk = { black: '#0D0D0D', night: '#141D26', blue: '#2B92D9', blueDark: '#1872AD', logo: '#0E98E6', onDark: '#FFFFFF', onDark2: 'rgba(255,255,255,0.72)', lineDark: 'rgba(255,255,255,0.16)', raisedDark: 'rgba(255,255,255,0.08)' } as const;
export { art, pageColours, paper } from './tokens';
/** A soft tint of a tone colour, for the ground behind an icon, a note or a pill. */
export const tint = (hex: string, a = 0.12): string => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? `rgba(${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${a})` : hex;
};
/** Depth for raised surfaces in the light scheme (in the dark scheme a lighter surface does the work). */
export const lift = Platform.select({ android: { elevation: 2 }, default: { shadowColor: '#0D0D0D', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } } }) as object;
