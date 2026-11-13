'use client'

import { useEffect, useRef } from 'react'

/**
 * Returns a ref. When element enters viewport (threshold: 0.12),
 * adds class "visible" which triggers the transition defined in globals.css.
 *
 * Apply class "fade-up", "fade-left", "fade-right", or "scale-in"
 * to the element alongside the ref.
 */
export function useFadeUp<T extends HTMLElement = HTMLDivElement>(
  threshold = 0.12,
) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold },
    )

    observer.observe(element)

    return () => {
      observer.disconnect()
    }
  }, [threshold])

  return ref
}
