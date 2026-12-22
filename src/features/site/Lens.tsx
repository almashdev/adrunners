'use client'

import { useEffect } from 'react'
import { startLens } from '@almash/kit/lens/recorder'
import { COOKIE_CHOICE_KEY } from '@/features/site/CookieNotice'
import { LENS_SKIP } from '@/lib/lens-skip'

// Lens (REQ-112, kit 0.46.0): clicks, scroll depth and a masked copy of public pages, only after the visitor chose "OK" in the
// cookie notice. Nothing typed is read; account, pay and private link pages are never recorded.
const consent = () => { try { return window.localStorage.getItem(COOKIE_CHOICE_KEY) === 'all' } catch { return false } }
export function Lens() {
  useEffect(() => { startLens({ consent, skip: LENS_SKIP }) }, [])
  return null
}
