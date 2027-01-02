'use client'

import { useEffect, useRef, type ReactNode } from 'react'

// What a person typed in the form inside comes back after a refresh or a lost page, in this tab only. Not kept: a tick (agreeing is done
// by hand each time), a drawing and a password. Forgotten when the tab closes.
// The kit's signing form keeps nothing itself: this belongs in the kit (sign-docs).
export function KeepTyped({ id, children }: { id: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), key = `typed:${id}`
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fields = () => [...el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[id], textarea[id]')].filter((f) => f instanceof HTMLTextAreaElement || ['text', 'email', 'tel'].includes(f.type))
    try {
      const old = JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, unknown>
      for (const f of fields()) {
        const v = old[f.id]
        if (typeof v !== 'string' || !v || f.value) continue
        // the browser's own setter and event, so the form's state sees it
        Object.getOwnPropertyDescriptor(f instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')?.set?.call(f, v)
        f.dispatchEvent(new Event('input', { bubbles: true }))
      }
    } catch { /* storage is off: nothing to bring back */ }
    const keep = () => { try { sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(fields().map((f) => [f.id, f.value])))) } catch { /* storage is off */ } }
    el.addEventListener('input', keep)
    return () => el.removeEventListener('input', keep)
  }, [key])
  return <div ref={box}>{children}</div>
}
