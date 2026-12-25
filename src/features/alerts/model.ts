// Alerts in a browser (0109): the small facts the card needs about this browser. No imports: used by the card and the tests.
export type AlertsAs = 'staff' | 'advertiser' | 'distributor'

/** A short name for this device ("iPhone, Safari"), so the list on the server can be read by a person. */
export function deviceLabel(ua: string): string {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua)) ? 'iPad'
    : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /Windows/.test(ua) ? 'Windows'
    : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Device'
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
    : /OPR\//.test(ua) ? 'Opera' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ''
  return br ? `${os}, ${br}` : os
}

/** iPhone and iPad: a site may alert only from the Home Screen (iOS 16.4 and later). */
export const isIos = (ua: string, maxTouchPoints = 0): boolean => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)

export type Support = 'ready' | 'ios_install' | 'unsupported' | 'blocked'
export function supportOf(b: { ua: string; maxTouchPoints?: number; standalone: boolean; hasPush: boolean; permission: 'default' | 'granted' | 'denied' | 'none' }): Support {
  if (isIos(b.ua, b.maxTouchPoints) && !b.standalone) return 'ios_install'
  if (!b.hasPush || b.permission === 'none') return 'unsupported'
  return b.permission === 'denied' ? 'blocked' : 'ready'
}

/** What a page load does. `mine`: this person turned alerts on in this browser and never turned them off. `known`: the
 *  server still holds this browser. Alerts that were on are set up again without a question when the browser still allows
 *  them; when it does not, the person is told that they stopped. */
export const nextStep = (s: { mine: boolean; known: boolean; allowed: boolean }): 'on' | 'again' | 'stopped' | 'off' =>
  s.known && s.allowed ? 'on' : !s.mine ? 'off' : s.allowed ? 'again' : 'stopped'
