'use client'

import { useState } from 'react'
import { useFadeUp } from '@/hooks/useFadeUp'
import {
  calcPrintPrice,
  calcDistPrice,
  BUNDLE_DISCOUNT as DEFAULT_BUNDLE_DISCOUNT,
  BASE_PRINT,
  COLOR_MULT,
  SIDES_MULT,
  PAPER_ADD,
  QTY_BREAKS,
  BASE_DIST,
  AREA_MULT,
  FREQ_MULT,
} from '@/lib/pricing'
import { EstimateModal } from './EstimateModal'

type Tab = 'Printing' | 'Distribution' | 'Bundle Both'

export type PricingConfig = {
  basePrint?: Record<string, number>
  colorMult?: Record<string, number>
  sidesMult?: Record<string, number>
  paperAdd?: Record<string, number>
  qtyBreaks?: [number, number][]
  baseDist?: number
  areaMult?: Record<string, number>
  freqMult?: Record<string, number>
  bundleDiscount?: number
}

const sizes = ['4x7', '4x9', '4x11', '5.5x8.5']
const colors = ['Full Colour', 'One Side Colour', 'Black & White']
const sides = ['Single Sided', 'Double Sided']
const papers = ['Standard', 'Heavy Stock (16pt)', 'Premium (18pt)']
const areaOptions = ['Mississauga', 'Oakville', 'Etobicoke', 'Brampton', 'Burlington']
const frequencies = ['One-Time', 'Monthly (4 drops)', 'Bi-Weekly (8 drops)']

export function Calculator({ pricingConfig }: { pricingConfig?: PricingConfig }) {
  const pc = pricingConfig ?? {}
  const effectiveBundleDiscount = pc.bundleDiscount ?? DEFAULT_BUNDLE_DISCOUNT
  const headerRef = useFadeUp()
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

  const printPrice = showPrint
    ? calcPrintPrice(
        printQty, size, color, side, paper,
        pc.basePrint ?? BASE_PRINT,
        pc.colorMult ?? COLOR_MULT,
        pc.sidesMult ?? SIDES_MULT,
        pc.paperAdd ?? PAPER_ADD,
        pc.qtyBreaks ?? QTY_BREAKS
      )
    : 0
  const distPrice = showDist
    ? calcDistPrice(
        distQty, selectedAreas, frequency,
        pc.baseDist ?? BASE_DIST,
        pc.areaMult ?? AREA_MULT,
        pc.freqMult ?? FREQ_MULT
      )
    : 0

  const subtotal = printPrice + distPrice
  const bundleDiscount = tab === 'Bundle Both' ? Math.round(subtotal * effectiveBundleDiscount) : 0
  const total = subtotal - bundleDiscount

  const toggleArea = (area: string) => {
    setSelectedAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    )
  }

  const configSummary = {
    tab,
    ...(showPrint && {
      size,
      color,
      sides: side,
      paper,
      printQuantity: printQty,
    }),
    ...(showDist && {
      areas: selectedAreas,
      distQuantity: distQty,
      frequency,
    }),
    printPrice,
    distPrice,
    bundleDiscount,
    total,
  }

  return (
    <>
      <section id="calculator" className="bg-white py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div ref={headerRef} className="fade-up">
            <span className="section-tag">Pricing Calculator</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
              Get an Instant Estimate
            </h2>
            <div className="mt-4 h-[3px] w-12 rounded-full bg-orange" />
            <p className="mt-4 max-w-xl text-mid">
              Configure your campaign below and get a ballpark price. When you&apos;re
              ready, submit it directly as an inquiry.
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
                      label={
                        <>
                          Quantity:{' '}
                          <span className="text-lg font-bold text-orange">
                            {printQty.toLocaleString()}
                          </span>
                        </>
                      }
                    >
                      <input
                        type="range"
                        min={500}
                        max={25000}
                        step={500}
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
                      label={
                        <>
                          Quantity:{' '}
                          <span className="text-lg font-bold text-orange">
                            {distQty.toLocaleString()}
                          </span>
                        </>
                      }
                    >
                      <input
                        type="range"
                        min={500}
                        max={25000}
                        step={500}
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

                {/* Total */}
                <div className="my-5 rounded-lg border border-orange/30 bg-white/6 p-4">
                  <span className="text-xs text-white/50">Estimated Total</span>
                  <p className="font-display text-3xl font-extrabold text-white">
                    <span className="text-orange">$</span>
                    {total.toLocaleString()}
                  </p>
                </div>

                <p className="mb-5 text-xs leading-relaxed text-white/35">
                  Estimates are approximate. Final pricing confirmed after
                  consultation.
                </p>

                <button
                  onClick={() => setModalOpen(true)}
                  className="btn-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-orange px-6 py-4 font-semibold text-white transition-all duration-200 hover:bg-orange-dark hover:shadow-lg hover:shadow-orange/25 hover:-translate-y-0.5"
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
  children,
}: {
  label: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-black">{label}</label>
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
          ? 'border-orange bg-orange-light text-orange'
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
      <span className={highlight ? 'text-orange' : 'text-white'}>{value}</span>
    </div>
  )
}
