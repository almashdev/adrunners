/** Minutes from UTC to Toronto at this moment: -300 in winter, -240 in summer. */
export const torontoOffset = (now: Date): number => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour12: false, hour: '2-digit', minute: '2-digit' }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value) % 24, m = Number(parts.find((p) => p.type === 'minute')?.value);
  let diff = h * 60 + m - (now.getUTCHours() * 60 + now.getUTCMinutes());
  if (diff > 720) diff -= 1440; if (diff < -720) diff += 1440;
  return diff;
};
