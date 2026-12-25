# Phone app: Back goes one page back, and pages have a bar with buttons (REQ-112)

No database change. The website stays the same.

- **Fixed:** a page opened from another page took its place, so Back skipped it: from a slot request opened in the list, Back went to the tabs and not to the list. Each page now opens on top of the one before. A page that is done (sign-in, payment, a sent request) is not returned to. The rule is `nextMove` in `src/routing.ts`.
- Pages over the tabs have the kit's bar (`native-app/bar`, kit 0.74.0): the system's own on an iPhone, the drawn one on Android. The page's name stands in it once the large one has scrolled away. Staff have Alerts in sight, and To do, Guide and Back to the start in the menu. An advertiser has their account in sight.
- Which page has which buttons stands once in `src/bar-map.ts`; a test fails for a staff or private page without a choice.
- The tabs keep the logo and the switch between portals at the top.
- A page, or a tab, loads again when the person comes back to it: a request paid on the page over it no longer shows as unpaid.
- Signing out, deleting the account or an ended session closes that person's pages first.
- Android: Back closes the page over the tabs before it changes the tab.

Kit 0.82.0 in the site and the app: when Apple or Firebase refuses our keys the `push` job fails with the reason, and self-healing tells the Admins (`src/server/push.ts`). The place of the upload line above the cookie button now comes from the kit.
