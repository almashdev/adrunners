'use client'
import { useEffect } from 'react'

/** ?lead= from an alert or a To do: the page goes to that lead and marks it (target:), also when it is in a closed part of the list. */
export function ShowLead({ id }: { id: string }) {
  useEffect(() => {
    const at = document.getElementById(`lead-${id}`)
    if (!at) return
    for (let d = at.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true
    window.location.replace(`#lead-${id}`)
  }, [id])
  return null
}
