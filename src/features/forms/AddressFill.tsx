'use client'

import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react'
import type { Hint } from '@/lib/address/lookup'

const ask = async <T,>(q: string): Promise<T | null> => { try { const r = await fetch(`/api/address?${q}`); return r.ok ? ((await r.json()) as T) : null } catch { return null } }
/** "l5b3c1" as people write it: "L5B 3C1". Anything else stays as typed. */
const tidy = (v: string) => { const s = v.replace(/[\s-]/g, '').toUpperCase(); return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(s) ? `${s.slice(0, 3)} ${s.slice(3)}` : v }

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'list'>
/** A postal code that says its town and province under it, so a typing slip shows. Only the first three characters are sent. */
export function PostalInput({ defaultValue, ...p }: Props) {
  const [v, setV] = useState(String(defaultValue ?? ''))
  const [place, setPlace] = useState('')
  const fsa = v.trim().slice(0, 3).toUpperCase(), whole = /^[A-Z]\d[A-Z]$/.test(fsa)
  useEffect(() => {
    if (!whole) return
    let on = true
    void ask<{ place: string | null }>(`postal=${fsa}`).then((r) => { if (on) setPlace(r?.place ?? '') })
    return () => { on = false }
  }, [fsa, whole])
  return (
    <>
      <input {...p} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => setV(tidy)} autoComplete="postal-code" autoCapitalize="characters" maxLength={7} />
      <span role="status" className="mt-1 block min-h-5 text-sm font-normal text-mid" data-testid="postal-place">{whole ? place : ''}</span>
    </>
  )
}
/** A town (or, with `hood`, a neighbourhood or postal area) with names to pick while typing. Any other words are fine too. */
export function PlaceInput({ hood = false, onValue, ...p }: Props & { hood?: boolean; onValue?: (v: string) => void }) {
  const id = useId(), [rows, setRows] = useState<Hint[]>([]), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const typed = (v: string) => {
    onValue?.(v); clearTimeout(timer.current)
    if (v.trim().length < 2 || rows.some((r) => r.name === v)) return
    timer.current = setTimeout(() => { void ask<{ rows: Hint[] }>(`${hood ? 'hood' : 'city'}=${encodeURIComponent(v.trim())}`).then((r) => setRows(r?.rows ?? [])) }, 200)
  }
  return (
    <>
      <input autoComplete={hood ? 'off' : 'address-level2'} {...p} list={id} onChange={(e) => typed(e.target.value)} />
      <datalist id={id}>{rows.map((r) => <option key={r.label} value={r.name}>{r.label}</option>)}</datalist>
    </>
  )
}
