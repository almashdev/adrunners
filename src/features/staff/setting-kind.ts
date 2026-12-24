/** How a setting is edited: a value, a list of numbers typed with commas, or any other list or group of values as JSON. */
export const settingKind = (v: unknown): 'string' | 'number' | 'boolean' | 'list' | 'object' =>
  typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'number' : Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number') ? 'list' : v !== null && typeof v === 'object' ? 'object' : 'string'
