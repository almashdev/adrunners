'use client'

import { sbtn2 } from './styles'

/** The way on after a money action was refused for an old second step (REQ-097): the hub asks for it again and comes back to this page. */
export function StepUp() {
  // a full page load on purpose: /sso/start is a route that leaves for the hub, not a page the router can open
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  return <button type="button" className={`${sbtn2} mt-2 min-h-[44px]`} data-testid="step-up" onClick={() => { window.location.assign(`/sso/start?fresh=1&next=${encodeURIComponent(window.location.pathname + window.location.search)}`) }}>Confirm with your second step</button>
}
