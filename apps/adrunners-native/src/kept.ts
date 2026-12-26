// The pages that open with no signal once they were opened before (REQ-112, kit native-app/saved). Pure, for the test. A
// distributor's routes keep their own copy (screens/partner/route-native.ts).
// `/meta` is not here: src/Offline.tsx asks it whether the site answers.
// Never here: receipts, files, sign-in and links with a key in them, investors, and every staff page (other people's details).
export const KEEP: RegExp[] = [
  // the site's pages
  /^\/v(?!\S*[0-9a-f]{32})(\/|\?|$)/, /^\/request\/options$/,
  // an advertiser's own things
  /^\/(me|account|updates|rewards|bookings(\/[^/?]+)?)$/
];
/** Private links stay off the phone. */
export const STRIP = /^url$/;
