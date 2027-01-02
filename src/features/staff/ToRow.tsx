'use client'

import { useEffect } from 'react'

/** A To do or an alert leads to one row (#doc-..., #p-...). The page arrives in parts, after the browser looked for the row, so it is shown from here. */
export function ToRow() {
  useEffect(() => { document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [])
  return null
}
