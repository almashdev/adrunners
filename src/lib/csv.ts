/** One CSV cell. A value that starts with = + - @, a tab or a line break is read by a spreadsheet as a formula, so it gets a
 *  leading apostrophe; a plain number stays a number. */
export const csvCell = (v: unknown): string => {
  const t = v === null || v === undefined ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t) ? `'${t}` : t;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
