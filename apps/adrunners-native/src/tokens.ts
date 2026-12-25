// Colours that are the same in both colour schemes. No React Native import, so the pure modules under test can read them; screens take them from ./theme.
/** What stays the same in both colour schemes: codes and artwork on paper (a scanner needs black on white), text on a colour the advertiser picked. */
export const paper = { white: '#FFFFFF', black: '#000000', text: '#111111' } as const;
/** The home page's drawings, in the website's colours (src/features/site/HeroStreet.tsx and ProofArt.tsx). */
export const art = {
  lamp: '#ffdf9a', muted: '#5b5650', wall: '#1d303d', pane: '#14222d', paneLine: 'rgba(255,255,255,0.09)', frame: '#c9c2b5', trim: '#f7f4ee', brassDark: '#8a672a', brass: '#e6c36f', brassLine: '#b98f3d',
  houses: [
    { wall: '#1d2b37', roof: '#2e4252', door: '#2b92d9' }, { wall: '#26313a', roof: '#3b4a56', door: '#c9502f' }, { wall: '#1b2933', roof: '#2b3d4b', door: '#f5f3ee' }, { wall: '#2a3640', roof: '#40505d', door: '#2f8f4e' },
    { wall: '#1e2c38', roof: '#304555', door: '#e0a63a' }, { wall: '#28333c', roof: '#3e4d59', door: '#2b92d9' }, { wall: '#1c2a35', roof: '#2d404f', door: '#a93f55' }, { wall: '#25313b', roof: '#3a4a57', door: '#f5f3ee' }
  ]
} as const;
/** The colours an advertiser can pick for a campaign page (the website's list). */
export const pageColours = ['#125C8C', '#1F6B3A', '#A3211F', '#7A3E9D', '#C2410C', '#0F7C86', '#1E2A3A', '#F2B134'] as const;
