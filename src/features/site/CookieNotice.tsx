'use client'

import '@almash/kit/ui/cookie-bar.css'
import { CookieBar } from '@almash/kit/ui/cookie-bar'

// The cookie notice is the kit's one compact bar (REQ-096, REQ-112). The site sets no tracking cookie; the choice stays in this
// browser. "OK" lets Lens record clicks and scrolling on public pages; "needed only" records nothing of the kind.
export const COOKIE_CHOICE_KEY = 'adr-cookie-choice'
const read = () => { try { return window.localStorage.getItem(COOKIE_CHOICE_KEY) } catch { return 'storage is off: no notice, nothing is stored' } }
export function CookieNotice() {
  return <CookieBar text="We record clicks and scrolling on our public pages to improve the site. No advertising trackers."
    decided={() => read() !== null}
    onChoice={(c) => { try { window.localStorage.setItem(COOKIE_CHOICE_KEY, c === 'all' ? 'all' : 'essential') } catch { /* fine */ } window.dispatchEvent(new Event('almash:consent')) }}
    privacyHref="/privacy" />
}
