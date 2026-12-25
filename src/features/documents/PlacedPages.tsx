'use client'

import { PdfPages } from './PdfPages'
import type { Field } from './model'
import { KIND_WORD } from './model'

/** A document that is on its way, as the signer sees it, with the places that wait for them outlined. */
export const PlacedPages = ({ url, fields }: { url: string; fields: Field[] }) => (
  <PdfPages url={url} over={(n) => fields.filter((f) => f.page === n && f.who === 'signer').map((f) => (
    <span key={f.id} title={f.label ?? KIND_WORD[f.kind]} className="absolute rounded-sm border-2 border-brand-dark bg-brand-light/50" style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }} />))} />)
