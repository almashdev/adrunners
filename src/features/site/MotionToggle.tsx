'use client'

import { useEffect, useState } from 'react'

// "Pause animations": stops every transition and animation on the site (html[data-motion='paused'] in globals.css) and
// remembers the choice on this device. Reduced motion in the system settings already does the same without this.
const KEY = 'adr.motion'
const read = (): boolean => { try { return window.localStorage.getItem(KEY) === 'paused' } catch { return false } }
const write = (on: boolean) => { try { window.localStorage.setItem(KEY, on ? 'paused' : 'on') } catch { /* private window: the choice lasts for this page only */ } }

export function MotionToggle() {
  const [paused, setPaused] = useState(false)
  // Reads the saved choice once after mount (localStorage does not exist on the server render).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { const p = read(); setPaused(p); if (p) document.documentElement.dataset.motion = 'paused' }, [])
  const flip = () => {
    const next = !paused
    setPaused(next); write(next)
    if (next) document.documentElement.dataset.motion = 'paused'; else delete document.documentElement.dataset.motion
  }
  return (
    <button type="button" onClick={flip} aria-pressed={paused} className="inline-flex min-h-[44px] items-center px-2 text-sm underline underline-offset-4">
      {paused ? 'Play animations' : 'Pause animations'}
    </button>
  )
}
