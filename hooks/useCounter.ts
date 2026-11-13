'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Animates a numeric value from 0 → target when the element enters the viewport.
 * Returns [ref, displayValue].
 */
export function useCounter(
  target: number,
  duration = 1600,
  threshold = 0.3,
) {
  const ref = useRef<HTMLElement>(null)
  const [count, setCount] = useState(0)
  const started = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true
          observer.disconnect()

          const startTime = performance.now()

          function tick(now: number) {
            const elapsed = now - startTime
            const progress = Math.min(elapsed / duration, 1)
            // ease-out cubic
            const eased = 1 - Math.pow(1 - progress, 3)
            setCount(Math.round(eased * target))
            if (progress < 1) requestAnimationFrame(tick)
          }

          requestAnimationFrame(tick)
        }
      },
      { threshold },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [target, duration, threshold])

  return [ref, count] as const
}
