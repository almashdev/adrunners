'use client'

import { useEffect, useRef } from 'react'

/**
 * Tracks mouse position within a container and exposes --glow-x / --glow-y
 * CSS custom properties on the element so you can use them in a radial-gradient.
 */
export function useMouseGlow<T extends HTMLElement = HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    function onMove(e: MouseEvent) {
      const rect = el!.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 100
      const y = ((e.clientY - rect.top) / rect.height) * 100
      el!.style.setProperty('--glow-x', `${x}%`)
      el!.style.setProperty('--glow-y', `${y}%`)
    }

    el.addEventListener('mousemove', onMove)
    return () => el.removeEventListener('mousemove', onMove)
  }, [])

  return ref
}
