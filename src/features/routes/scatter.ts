/** Places as dots in a 0 to 100 square with the true shape kept (north up). Staff pages only: the advertiser's dots are
 *  rounded and scaled in the database (app.delivery_proof), so a coordinate never leaves it. */
export function scatter(p: Array<[number, number]>): Array<[number, number]> {
  if (!p.length) return []
  const lat = p.map((x) => x[0]), lng = p.map((x) => x[1]), y0 = Math.min(...lat), y1 = Math.max(...lat), x0 = Math.min(...lng), x1 = Math.max(...lng)
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180), w = Math.max((x1 - x0) * k, y1 - y0, 0.0005)
  return p.map(([a, b]) => [Math.round((50 + (((b - (x0 + x1) / 2) * k) / w) * 90) * 10) / 10, Math.round((50 - ((a - (y0 + y1) / 2) / w) * 90) * 10) / 10])
}
