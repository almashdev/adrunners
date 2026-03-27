import { createServiceClient } from '@/lib/supabase/server'
import { Calculator } from './Calculator'
import type { PricingConfig } from './Calculator'

export const revalidate = 60

export async function CalculatorSection() {
  let pricingConfig: PricingConfig | undefined

  try {
    const supabase = createServiceClient()
    const { data } = await supabase
      .from('adrunners_pricing_rules')
      .select('*')
      .eq('active', true)

    if (data && data.length > 0) {
      pricingConfig = buildPricingConfig(data)
    }
  } catch {
    // Fall back to hardcoded defaults
  }

  return <Calculator pricingConfig={pricingConfig} />
}

type Rule = {
  type: string
  format: string | null
  quantity_min: number | null
  quantity_max: number | null
  price_per_unit_cad: number | null
  flat_price_cad: number | null
  notes: string | null
}

function buildPricingConfig(rules: Rule[]): PricingConfig {
  const basePrint: Record<string, number> = {}
  const colorMult: Record<string, number> = {}
  const sidesMult: Record<string, number> = {}
  const paperAdd: Record<string, number> = {}
  const qtyBreaks: [number, number][] = []
  let baseDist: number | undefined
  const areaMult: Record<string, number> = {}
  const freqMult: Record<string, number> = {}
  let bundleDiscount: number | undefined

  for (const r of rules) {
    const val = r.price_per_unit_cad ?? 0
    const notes = r.notes ?? ''

    if (r.type === 'printing') {
      if (notes.startsWith('size_')) {
        basePrint[notes.replace('size_', '')] = val
      } else if (notes.startsWith('color_')) {
        colorMult[notes.replace('color_', '')] = val
      } else if (notes.startsWith('sides_')) {
        sidesMult[notes.replace('sides_', '')] = val
      } else if (notes.startsWith('paper_')) {
        paperAdd[notes.replace('paper_', '')] = val
      } else if (notes === 'qty_break' && r.quantity_min != null) {
        qtyBreaks.push([r.quantity_min, val])
      }
    } else if (r.type === 'distribution') {
      if (notes === 'base') {
        baseDist = val
      } else if (notes.startsWith('area_')) {
        areaMult[notes.replace('area_', '')] = val
      } else if (notes.startsWith('freq_')) {
        freqMult[notes.replace('freq_', '')] = val
      }
    } else if (r.type === 'bundle' && notes === 'discount') {
      bundleDiscount = val
    }
  }

  return {
    ...(Object.keys(basePrint).length > 0 && { basePrint }),
    ...(Object.keys(colorMult).length > 0 && { colorMult }),
    ...(Object.keys(sidesMult).length > 0 && { sidesMult }),
    ...(Object.keys(paperAdd).length > 0 && { paperAdd }),
    ...(qtyBreaks.length > 0 && { qtyBreaks: qtyBreaks.sort((a, b) => a[0] - b[0]) }),
    ...(baseDist !== undefined && { baseDist }),
    ...(Object.keys(areaMult).length > 0 && { areaMult }),
    ...(Object.keys(freqMult).length > 0 && { freqMult }),
    ...(bundleDiscount !== undefined && { bundleDiscount }),
  }
}
