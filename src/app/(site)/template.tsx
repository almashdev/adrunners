'use client'

import { useEffect, useState } from 'react'

// A short fade between pages. The first page a visitor opens is never faded (it would delay what they came to read).
let opened = false
export default function Template({ children }: { children: React.ReactNode }) {
  const [fade] = useState(() => opened)
  useEffect(() => { opened = true }, [])
  return <div className={fade ? 'page-in' : undefined}>{children}</div>
}
