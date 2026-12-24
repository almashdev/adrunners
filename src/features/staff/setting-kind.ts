/** How a setting is edited: a value, a list of numbers, or shown only (tables of tiers, which are not one field). */
export const settingKind = (v: unknown): 'string' | 'number' | 'boolean' | 'list' | 'fixed' =>
  typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'number' : typeof v === 'string' ? 'string' : Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number') ? 'list' : 'fixed'
