import type { Portal } from '@almash/kit/native-app/PortalShell';
import { RouteView } from './screens/RouteView';
import { Bookings } from './screens/Bookings';
import { Updates } from './screens/Updates';
import { Settings } from './screens/Settings';
import { go } from './nav';
import { staffPortals } from './screens/staff/portal';
import { partnerPortals } from './screens/partner/portal';

// One app, several portals. The public site is always there (it is the website, app-optimized); the others appear with the
// person's roles. Staff and partner portals are built in their own areas (src/screens/staff, src/screens/partner).
export function buildPortals(signedOut: () => void, signedInAs: { advertiser: boolean }): Portal[] {
  return [
    { id: 'site', label: 'Site', role: 'public', tabs: [
      { id: 'home', label: 'Home', render: () => <RouteView path="/" /> },
      { id: 'advertise', label: 'Advertise', render: () => <RouteView path="/advertise" /> },
      { id: 'pricing', label: 'Pricing', render: () => <RouteView path="/pricing" /> },
      { id: 'request', label: 'Request', render: () => <RouteView path="/request" /> },
      { id: 'menu', label: 'Menu', render: () => <RouteView path={signedInAs.advertiser ? '/__menu?in=1' : '/__menu'} /> }
    ] },
    { id: 'advertiser', label: 'My slots', role: 'advertiser', tabs: [
      { id: 'slots', label: 'Your slots', render: () => <Bookings open={(number) => go(`/account/bookings/${number}`)} /> },
      { id: 'updates', label: 'Updates', render: () => <Updates /> },
      { id: 'settings', label: 'Settings', render: () => <Settings signedOut={signedOut} /> }
    ] },
    ...partnerPortals(), ...staffPortals()
  ];
}
