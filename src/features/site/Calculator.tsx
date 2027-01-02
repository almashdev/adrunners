'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { emitTrack } from '@almash/kit/track/emit'
import { estimate, printNudge, type EstimateTab, type RateCard } from '@/lib/pricing'
import { shareText } from '@/features/site/pages-copy'
import { nextRun, requestHref } from '@/features/request/quick'
import { useSite } from './SiteContext'
import { EstimateModal } from './EstimateModal'
import { CALC_HEADER } from './home-copy'
import { Arrow, btn, btnOnDark, Section, SectionHead } from './Parts'

type Tab = EstimateTab

export function Calculator() {
  const { site, card } = useSite()
  const sizes = Object.keys(card.print_base)
  const colors = Object.keys(card.color_mult)
  const sides = Object.keys(card.sides_mult)
  const papers = Object.keys(card.paper_add)
  const areaOptions = site.areas.map((a) => a.name)
  const frequencies = Object.keys(card.freq_mult)
  const [tab, setTab] = useState<Tab>('Bundle Both')
  const [modalOpen, setModalOpen] = useState(false)

  // Print options
  const [size, setSize] = useState('4x9')
  const [color, setColor] = useState('Full Colour')
  const [side, setSide] = useState('Double Sided')
  const [paper, setPaper] = useState('Standard')
  const [printQty, setPrintQty] = useState(2500)

  // Distribution options
  const [selectedAreas, setSelectedAreas] = useState<string[]>(site.areas.slice(0, 1).map((a) => a.name))
  const [distQty, setDistQty] = useState(2500)
  const [frequency, setFrequency] = useState('One-Time')

  const showPrint = tab === 'Printing' || tab === 'Bundle Both'
  const showDist = tab === 'Distribution' || tab === 'Bundle Both'

  const config = {
    tab,
    ...(showPrint && { size, color, sides: side, paper, printQuantity: printQty }),
    ...(showDist && { areas: selectedAreas, distQuantity: distQty, frequency }),
  }
  const { printPrice, distPrice, bundleDiscount, total } = estimate(card, config)
  const nudge = printNudge(card, config)

  const toggleArea = (area: string) => {
    setSelectedAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    )
  }

  const configSummary = { ...config, printPrice, distPrice, bundleDiscount, total }

  const price = total, unit = 'Estimated Total'
  const single = tab === 'Bundle Both' ? null : estimate(card, { ...config, tab: 'Bundle Both', size, color, sides: side, paper, printQuantity: showPrint ? printQty : distQty, areas: selectedAreas, distQuantity: showDist ? distQty : printQty, frequency })
  const firstArea = site.areas.find((a) => a.name === selectedAreas[0])
  const run = nextRun(firstArea)

  return (
    <>
      <Section id="calculator" tone="white">
        <SectionHead tag={CALC_HEADER.tag} title={CALC_HEADER.title} lead={CALC_HEADER.lead} />
        <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
          <div className="min-w-0 rounded-3xl border border-black/10 bg-cream p-4 sm:p-7 lg:p-9">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.6rem),1fr))] rounded-xl border border-black/10 bg-white p-1" role="group" aria-label="What you need">
              {(['Printing', 'Distribution', 'Bundle Both'] as Tab[]).map((t) => (
                <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t}
                  className={`min-h-[48px] min-w-0 rounded-lg px-1 py-2 text-[0.8125rem] font-semibold leading-tight transition-colors sm:px-4 sm:text-[0.9375rem] ${tab === t ? 'bg-black text-white' : 'text-mid hover:text-black'}`}>{t}</button>
              ))}
            </div>
            <div className="mt-7 space-y-9">
              {showPrint && (
                <div className="space-y-5">
                  <h3 className="font-display text-lg font-bold text-black">Printing Options</h3>
                  <FieldGroup label="Size">{pick(sizes, size, setSize)}</FieldGroup>
                  <FieldGroup label="Print Colour">{pick(colors, color, setColor)}</FieldGroup>
                  <FieldGroup label="Print Sides">{pick(sides, side, setSide)}</FieldGroup>
                  <FieldGroup label="Paper Stock">{pick(papers, paper, setPaper)}</FieldGroup>
                  <QtyRange id="calc-print-qty" label="Pieces to print" value={printQty} onChange={setPrintQty} card={card} />
                </div>
              )}
              {showDist && (
                <div className="space-y-5">
                  <h3 className="font-display text-lg font-bold text-black">Distribution Options</h3>
                  <FieldGroup label="Areas"><div className="flex flex-wrap gap-2">{areaOptions.map((a) => <RadioOption key={a} value={a} selected={selectedAreas.includes(a)} onClick={() => toggleArea(a)} />)}</div></FieldGroup>
                  <QtyRange id="calc-dist-qty" label="Doors to reach" value={distQty} onChange={setDistQty} card={card} />
                  <FieldGroup label="Frequency">{pick(frequencies, frequency, setFrequency)}</FieldGroup>
                </div>
              )}
            </div>
          </div>

          <div className="sticky bottom-[4.75rem] z-10 h-fit rounded-3xl bg-black p-5 text-white shadow-2xl shadow-black/25 sm:p-7 lg:bottom-auto lg:top-24" data-noabar="" data-testid="estimate">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 lg:block">
              <div><h3 className="font-display text-lg font-bold lg:text-xl">Your Estimate</h3><p className="text-xs text-white/65 lg:hidden">{unit}</p></div>
              <p className="font-display text-3xl font-extrabold leading-none lg:mt-4 lg:text-5xl" aria-live="polite"><span key={price} className="stat-value"><span className="text-brand">$</span>{price.toLocaleString('en-CA')}</span></p>
            </div>
            <div className="hidden lg:block">
              <p className="mt-1 text-xs text-white/65">{unit}</p>
              <div className="mt-5">
                {showPrint && <LineItem label={`Printing (${printQty.toLocaleString('en-CA')})`} value={`$${printPrice.toLocaleString('en-CA')}`} />}
                {showDist && <LineItem label={`Distribution (${distQty.toLocaleString('en-CA')})`} value={`$${distPrice.toLocaleString('en-CA')}`} />}
                {bundleDiscount > 0 && <LineItem label={`Bundle Discount (${shareText(card.bundle_discount)})`} value={`-$${bundleDiscount.toLocaleString('en-CA')}`} highlight />}
              </div>
            </div>
            {nudge && (
              <p className="mt-4 hidden flex-wrap items-center gap-3 rounded-xl bg-white/10 p-3 text-xs text-white/85 sm:flex" role="status" data-testid="estimate-upsell">
                <span className="min-w-[10rem] flex-1">{nudge.text}</span>
                <button type="button" className="min-h-[44px] rounded-lg bg-white px-3 font-semibold text-black" onClick={() => setPrintQty(printQty + nudge.addQty)} data-testid="estimate-upsell-add">{nudge.button}</button>
              </p>
            )}
            {single && <p className="mt-4 hidden text-sm text-white/75 lg:block">Printed and delivered together: about ${single.total.toLocaleString('en-CA')}, bundle discount included.</p>}
            <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2.5 lg:mt-5 lg:grid-cols-1">
              <Link href={requestHref({ area: firstArea?.slug, run: run?.id, qty: showDist ? distQty : printQty })} className={`${btn} whitespace-nowrap !px-3 text-[0.9375rem]`}>Request a slot<span className="hidden min-[400px]:contents"><Arrow /></span></Link>
              <button type="button" onClick={() => { setModalOpen(true); emitTrack({ k: 'estimate_open' }) }} className={`${btnOnDark} !px-3 text-[0.9375rem]`}>Send as inquiry</button>
            </div>
            <p className="mt-4 hidden text-xs leading-relaxed text-white/65 lg:block">Estimates are approximate. Final pricing confirmed after consultation.</p>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-mid lg:hidden">Estimates are approximate. Final pricing confirmed after consultation.</p>
      </Section>

      <EstimateModal open={modalOpen} onClose={() => setModalOpen(false)} config={configSummary} />
    </>
  )
}

const pick = (options: string[], value: string, set: (v: string) => void) => <div className="flex flex-wrap gap-2">{options.map((o) => <RadioOption key={o} value={o} selected={value === o} onClick={() => set(o)} />)}</div>

function QtyRange({ id, label, value, onChange, card }: { id: string; label: string; value: number; onChange: (n: number) => void; card: RateCard }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 flex items-baseline justify-between gap-3 text-sm font-semibold text-black"><span>{label}</span><span className="font-display text-2xl font-extrabold tabular-nums text-brand-dark">{value.toLocaleString('en-CA')}</span></label>
      <input id={id} type="range" min={card.qty_min} max={card.qty_max} step={card.qty_step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" style={{ ['--fill' as string]: `${((value - card.qty_min) / (card.qty_max - card.qty_min)) * 100}%` }} />
      <p className="mt-1.5 flex justify-between text-xs text-mid"><span>{card.qty_min.toLocaleString('en-CA')}</span><span>{card.qty_max.toLocaleString('en-CA')}</span></p>
    </div>
  )
}

function FieldGroup({
  label,
  htmlFor,
  children,
}: {
  label: React.ReactNode
  /** the id of the one control this label names; without it the label names the group of buttons below it */
  htmlFor?: string
  children: React.ReactNode
}) {
  const id = useId()
  if (htmlFor) {
    return (
      <div>
        <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-black">{label}</label>
        {children}
      </div>
    )
  }
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-2 block text-sm font-medium text-black">{label}</p>
      {children}
    </div>
  )
}

function RadioOption({
  value,
  selected,
  onClick,
}: {
  value: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-[44px] rounded-xl border-2 px-3.5 py-2 text-sm font-semibold sm:px-4 ${
        selected
          ? 'border-brand-dark bg-brand-light text-brand-deep'
          : 'border-black/10 bg-white text-mid hover:border-black/35 hover:text-black'
      }`}
    >
      {value}
    </button>
  )
}

function LineItem({
  label,
  value,
  highlight = false,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className="flex justify-between border-b border-white/8 py-2.5 text-sm">
      <span className="text-white/70">{label}</span>
      <span className={highlight ? 'text-brand' : 'text-white'}>{value}</span>
    </div>
  )
}
