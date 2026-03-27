export const BASE_PRINT: Record<string, number> = {
  '4x7': 0.06,
  '4x9': 0.075,
  '4x11': 0.09,
  '5.5x8.5': 0.11,
}

export const COLOR_MULT: Record<string, number> = {
  'Full Colour': 1,
  'One Side Colour': 0.82,
  'Black & White': 0.6,
}

export const SIDES_MULT: Record<string, number> = {
  'Single Sided': 1,
  'Double Sided': 1.55,
}

export const PAPER_ADD: Record<string, number> = {
  Standard: 0,
  'Heavy Stock (16pt)': 0.008,
  'Premium (18pt)': 0.014,
}

// qty >= threshold → apply multiplier
export const QTY_BREAKS: [number, number][] = [
  [500, 1],
  [1000, 0.88],
  [2500, 0.8],
  [5000, 0.74],
  [10000, 0.68],
  [25000, 0.62],
]

export const BASE_DIST = 0.08

export const AREA_MULT: Record<string, number> = {
  Mississauga: 1,
  Oakville: 1.05,
  Etobicoke: 1,
  Brampton: 0.97,
  Burlington: 1.08,
}

export const FREQ_MULT: Record<string, number> = {
  'One-Time': 1,
  'Monthly (4 drops)': 3.6,
  'Bi-Weekly (8 drops)': 6.8,
}

export function calcPrintPrice(
  qty: number,
  size: string,
  color: string,
  sides: string,
  paper: string,
  basePrint = BASE_PRINT,
  colorMult = COLOR_MULT,
  sidesMult = SIDES_MULT,
  paperAdd = PAPER_ADD,
  qtyBreaks = QTY_BREAKS
): number {
  const base = basePrint[size] ?? 0.075
  const cm = colorMult[color] ?? 1
  const sm = sidesMult[sides] ?? 1
  const pm = paperAdd[paper] ?? 0
  const qtyMult = qtyBreaks.reduce(
    (acc, [threshold, mult]) => (qty >= threshold ? mult : acc),
    1
  )
  return Math.round(qty * (base + pm) * cm * sm * qtyMult)
}

export function calcDistPrice(
  qty: number,
  areas: string[],
  frequency: string,
  baseDist = BASE_DIST,
  areaMult = AREA_MULT,
  freqMult = FREQ_MULT
): number {
  const am =
    areas.length > 0
      ? areas.reduce((s, a) => s + (areaMult[a] ?? 1), 0) / areas.length
      : 1
  const fm = freqMult[frequency] ?? 1
  return Math.round(qty * baseDist * am * fm)
}

export const BUNDLE_DISCOUNT = 0.1 // 10% discount for bundling
