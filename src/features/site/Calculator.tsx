'use client'

import { useId, useState } from 'react'
import { useFadeUp } from '@/features/site/hooks/useFadeUp'
import { emitTrack } from '@almash/kit/track/emit'
import { estimate, printNudge, type EstimateTab } from '@/lib/pricing'
import { useSite } from './SiteContext'
import { EstimateModal } from './EstimateModal'
import { CALC_HEADER } from './home-copy'

type Tab = EstimateTab

export function Calculator() {
  const headerRef = useFadeUp()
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
  const [selectedAreas, setSelectedAreas] = useState<string[]>(['Mississauga'])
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

  return (
    <>
      <section id="calculator" className="bg-white py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div ref={headerRef} className="fade-up">
            <span className="section-tag">{CALC_HEADER.tag}</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
              {CALC_HEADER.title}
            </h2>
            <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />
            <p className="mt-4 max-w-xl text-mid">
              {CALC_HEADER.lead}
            </p>
          </div>

          {/* Main card */}
          <div className="mt-12 rounded-2xl border border-border bg-cream p-6 lg:p-12">
            {/* Tabs */}
            <div className="mb-8 overflow-x-auto">
              <div className="w-fit rounded-lg border border-border bg-white p-1">
                <div className="flex">
                  {(['Printing', 'Distribution', 'Bundle Both'] as Tab[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className={`min-h-[44px] whitespace-nowrap rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
                        tab === t
                          ? 'bg-black text-white'
                          : 'text-mid hover:text-black'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Two-column layout */}
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_340px]">
              {/* Fields column */}
              <div className="order-2 lg:order-1 space-y-8">
                {/* Print fields */}
                {showPrint && (
                  <div className="space-y-6">
                    <h3 className="font-display text-lg font-bold text-black">
                      Printing Options
                    </h3>

                    {/* Size */}
                    <FieldGroup label="Size">
                      <div className="flex flex-wrap gap-2">
                        {sizes.map((s) => (
                          <RadioOption
                            key={s}
                            value={s}
                            selected={size === s}
                            onClick={() => setSize(s)}
                          />
                        ))}
                      </div>
                    </FieldGroup>

                    {/* Color */}
                    <FieldGroup label="Print Colour">
                      <div className="flex flex-wrap gap-2">
                        {colors.map((c) => (
                          <RadioOption
                            key={c}
                            value={c}
                            selected={color === c}
                            onClick={() => setColor(c)}
                          />
                        ))}
                      </div>
                    </FieldGroup>

                    {/* Sides */}
                    <FieldGroup label="Print Sides">
                      <div className="flex flex-wrap gap-2">
                        {sides.map((s) => (
                          <RadioOption
                            key={s}
                            value={s}
                            selected={side === s}
                            onClick={() => setSide(s)}
                          />
                        ))}
                      </div>
                    </FieldGroup>

                    {/* Paper Stock */}
                    <FieldGroup label="Paper Stock">
                      <div className="flex flex-wrap gap-2">
                        {papers.map((p) => (
                          <RadioOption
                            key={p}
                            value={p}
                            selected={paper === p}
                            onClick={() => setPaper(p)}
                          />
                        ))}
                      </div>
                    </FieldGroup>

                    {/* Print Quantity */}
                    <FieldGroup
                      htmlFor="calc-print-qty"
                      label={
                        <>
                          Quantity:{' '}
                          <span className="text-lg font-bold text-brand-dark">
                            {printQty.toLocaleString()}
                          </span>
                        </>
                      }
                    >
                      <input
                        id="calc-print-qty"
                        type="range"
                        min={card.qty_min}
                        max={card.qty_max}
                        step={card.qty_step}
                        value={printQty}
                        onChange={(e) => setPrintQty(Number(e.target.value))}
                        className="w-full"
                      />
                    </FieldGroup>
                  </div>
                )}

                {/* Distribution fields */}
                {showDist && (
                  <div className="space-y-6">
                    <h3 className="font-display text-lg font-bold text-black">
                      Distribution Options
                    </h3>

                    {/* Areas */}
                    <FieldGroup label="Areas">
                      <div className="grid grid-cols-2 gap-2">
                        {areaOptions.map((a) => (
                          <RadioOption
                            key={a}
                            value={a}
                            selected={selectedAreas.includes(a)}
                            onClick={() => toggleArea(a)}
                          />
                        ))}
                      </div>
                    </FieldGroup>

                    {/* Dist Quantity */}
                    <FieldGroup
                      htmlFor="calc-dist-qty"
                      label={
                        <>
                          Quantity:{' '}
                          <span className="text-lg font-bold text-brand-dark">
                            {distQty.toLocaleString()}
                          </span>
                        </>
                      }
                    >
                      <input
                        id="calc-dist-qty"
                        type="range"
                        min={card.qty_min}
                        max={card.qty_max}
                        step={card.qty_step}
                        value={distQty}
                        onChange={(e) => setDistQty(Number(e.target.value))}
                        className="w-full"
                      />
                    </FieldGroup>

                    {/* Frequency */}
                    <FieldGroup label="Frequency">
                      <div className="flex flex-wrap gap-2">
                        {frequencies.map((f) => (
                          <RadioOption
                            key={f}
                            value={f}
                            selected={frequency === f}
                            onClick={() => setFrequency(f)}
                          />
                        ))}
                      </div>
                    </FieldGroup>
                  </div>
                )}
              </div>

              {/* Estimate panel */}
              <div className="order-1 lg:order-2 rounded-2xl bg-black p-8 lg:sticky lg:top-24 lg:self-start">
                <h3 className="font-display text-xl font-bold text-white">
                  Your Estimate
                </h3>

                <div className="mt-6 space-y-0">
                  {showPrint && (
                    <LineItem
                      label={`Printing (${printQty.toLocaleString()})`}
                      value={`$${printPrice.toLocaleString()}`}
                    />
                  )}
                  {showDist && (
                    <LineItem
                      label={`Distribution (${distQty.toLocaleString()})`}
                      value={`$${distPrice.toLocaleString()}`}
                    />
                  )}
                  {tab === 'Bundle Both' && bundleDiscount > 0 && (
                    <LineItem
                      label="Bundle Discount (10%)"
                      value={`-$${bundleDiscount.toLocaleString()}`}
                      highlight
                    />
                  )}
                </div>

                {nudge && (
                  <p className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-white/10 p-3 text-xs text-white/80" role="status" data-testid="estimate-upsell">
                    <span className="min-w-[10rem] flex-1">{nudge.text}</span>
                    <button type="button" className="font-semibold text-brand underline" onClick={() => setPrintQty(printQty + nudge.addQty)} data-testid="estimate-upsell-add">{nudge.button}</button>
                  </p>
                )}
                {/* Total */}
                <div className="my-5 rounded-lg border border-brand/30 bg-white/6 p-4">
                  <span className="text-xs text-white/50">Estimated Total</span>
                  <p className="font-display text-3xl font-extrabold text-white">
                    <span className="text-brand">$</span>
                    {total.toLocaleString()}
                  </p>
                </div>

                <p className="mb-5 text-xs leading-relaxed text-white/60">
                  Estimates are approximate. Final pricing confirmed after
                  consultation.
                </p>

                <button
                  onClick={() => { setModalOpen(true); emitTrack({ k: 'estimate_open' }) }}
                  className="btn btn--primary btn-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-brand-dark px-6 py-4 font-semibold text-white transition-all duration-200 hover:bg-brand-deep hover:shadow-lg hover:shadow-brand/25 hover:-translate-y-0.5"
                >
                  Submit This Estimate as Inquiry <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <EstimateModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        config={configSummary}
      />
    </>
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
      onClick={onClick}
      className={`min-h-[44px] rounded-md border-2 px-4 py-2.5 text-sm font-semibold transition-all ${
        selected
          ? 'border-brand bg-brand-light text-brand-dark'
          : 'border-border text-mid hover:border-black/30'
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
