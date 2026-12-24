// Pure helpers for the home page's own motion (tested in logic.test.ts): how the street and the logo are timed.
/** The street's hanger for door k: where it is on its 9 second loop (0..1), and its keyframes (the site's street-drop). */
export const STREET = {
  loopMs: 9000, stepMs: 700,
  input: [0, 0.06, 0.1, 0.14, 0.8, 0.9, 1],
  dropY: [-60, 0, 0, 0, 0, 10, 10],
  turn: [0, 14, -9, 0, 0, 0, 0],
  fade: [0, 1, 1, 1, 1, 0, 0],
} as const;
/** Logo draw: letters settle in with a 40 ms stagger, line 300 ms then fill 250 ms (the site's logo-line and logo-fill). */
export const LOGO = { stepMs: 40, lineMs: 300, fillMs: 250 } as const;
export const WORDMARK: ReadonlyArray<readonly [string, 'brand' | 'white']> = [['A', 'brand'], ['d', 'brand'], ['R', 'white'], ['u', 'white'], ['n', 'white'], ['n', 'white'], ['e', 'white'], ['r', 'white'], ['s', 'white']];
/** The eight houses of the street, in the website's colours (HeroStreet.tsx). */
export const HOUSES = [
  { wall: '#1d2b37', roof: '#2e4252', door: '#2b92d9' }, { wall: '#26313a', roof: '#3b4a56', door: '#c9502f' }, { wall: '#1b2933', roof: '#2b3d4b', door: '#f5f3ee' }, { wall: '#2a3640', roof: '#40505d', door: '#2f8f4e' },
  { wall: '#1e2c38', roof: '#304555', door: '#e0a63a' }, { wall: '#28333c', roof: '#3e4d59', door: '#2b92d9' }, { wall: '#1c2a35', roof: '#2d404f', door: '#a93f55' }, { wall: '#25313b', roof: '#3a4a57', door: '#f5f3ee' },
] as const;
export type QuickRun = { id: string; day: string; open: number; capacity: number; taken: string[] };
export type QuickArea = { slug: string; name: string; price: number; runs: QuickRun[] };
export type Quick = { title: string; area: string; industry: string; cta: string; line: string; qty: number; areas: QuickArea[]; industries: Array<{ id: string; name: string }> };
/** The first run with an open slot where the industry is still free: the website's nextRun. */
export const pickRun = (a: QuickArea, industry: string): QuickRun | undefined => a.runs.find((r) => r.open > 0 && !(industry && industry !== 'other' && r.taken.includes(industry)));
export const requestPath = (area: string, run: string | undefined, industry: string, qty: number): string =>
  `/request?${[['area', area], ['run', run], ['industry', industry], ['qty', String(qty)]].filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&')}`;
