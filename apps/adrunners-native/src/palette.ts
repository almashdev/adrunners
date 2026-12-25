// AdRunners' name, colours (light and dark) and text sizes. No import: the script that builds the widget's first look reads files, never packages (src/widgets/look.ts).
export const palette = {
  name: 'AdRunners',
  light: { ink: '#1872AD', ink2: '#125C8C', onInk: '#FFFFFF', bg: '#F5F3EE', card: '#FFFFFF', surface: '#E6F3FA', text: '#0D0D0D', text2: '#5B5650', line: 'rgba(13,13,13,0.12)', accent: '#2B92D9', accentInk: '#0D0D0D', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D' },
  dark: { ink: '#71C0F0', ink2: '#9AD3F5', onInk: '#0D0D0D', bg: '#0F1519', card: '#172027', surface: '#1F2C35', text: '#ECF2F5', text2: '#A9B8C0', line: 'rgba(236,242,245,0.14)', accent: '#2B92D9', accentInk: '#0D0D0D', ok: '#6FCF9F', warn: '#F0A060', bad: '#FF8A80' }
};
/** Text sizes. Inputs are 16 or more so iOS never zooms. */
export const type = { tiny: 11, small: 13, body: 16, input: 16, h3: 17, h2: 20, h1: 28, display: 36, hero: 52 } as const;
