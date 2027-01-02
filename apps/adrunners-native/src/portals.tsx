import type { AppPortal } from './Shell';
import { BRAND } from './brand';
import { RouteView } from './screens/RouteView';
import { Split } from './screens/Split';
import { Bookings } from './screens/Bookings';
import { Updates } from './screens/Updates';
import { Settings } from './screens/Settings';
import { go } from './nav';
import { staffPortals } from './screens/staff/portal';
import { partnerPortals } from './screens/partner/portal';

// One app, several portals. The public site is always there (it is the website, app-optimized); the others appear with the
// person's roles. Staff and partner portals are built in their own areas (src/screens/staff, src/screens/partner).
export function buildPortals(signedOut: () => void, signedInAs: { advertiser: boolean }): AppPortal[] {
  return [
    { id: 'site', label: BRAND.name, role: 'public', icon: 'globe', tabs: [
      { id: 'home', path: '/', label: 'Home', icon: 'house', render: () => <RouteView path="/" /> },
      { id: 'advertise', path: '/advertise', label: 'Advertise', icon: 'megaphone', render: () => <RouteView path="/advertise" /> },
      { id: 'pricing', path: '/pricing', label: 'Pricing', icon: 'tag', render: () => <RouteView path="/pricing" /> },
      { id: 'request', path: '/request', label: 'Request', icon: 'send', render: () => <RouteView path="/request" /> },
      { id: 'menu', label: 'Menu', icon: 'menu', render: () => <RouteView path={signedInAs.advertiser ? '/__menu?in=1' : '/__menu'} /> }
    ] },
    { id: 'advertiser', label: 'My slots', role: 'advertiser', icon: 'calendar-days', tabs: [
      { id: 'slots', label: 'Your slots', icon: 'calendar-days', render: () => <Split takes={(href) => href.startsWith('/my-request/')} show={(path) => <RouteView path={path} />}><Bookings open={(token) => go(`/my-request/${token}`)} /></Split> },
      { id: 'updates', label: 'Updates', icon: 'bell', render: () => <Updates /> },
      { id: 'settings', label: 'Settings', icon: 'settings', render: () => <Settings signedOut={signedOut} /> }
    ] },
    ...partnerPortals(), ...staffPortals()
  ];
}
