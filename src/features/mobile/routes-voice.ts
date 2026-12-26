import type { MobileRoute } from './contract.ts';

/** Speak instead of typing and Fill by voice in the app (REQ-112). `public` to the core handler: the handler finds the staff
 *  member or the advertiser from the token itself (src/server/mobile/voice.ts). */
export const VOICE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/voice', auth: 'public', perMinute: 30, what: 'Staff and advertisers: is voice on' },
  { method: 'POST', path: '/voice', auth: 'public', perMinute: 10, what: 'Staff and advertisers: a voice clip to its words' }
] as const;
