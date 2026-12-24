import { calendarDay } from '@/lib/clock'
// the same words on the server and in the browser (the reference platform's Release 46)
export const runDate = (iso: string) => calendarDay(iso, true)
