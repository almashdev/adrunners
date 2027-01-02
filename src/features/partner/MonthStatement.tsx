import { calendarDay } from '@/lib/clock'
import { STATEMENT_COPY, statementLine, statementTotals, type MonthStatement as Statement } from './copy'

/** One month, as the distributor and staff both see it (0209). */
export function MonthStatement({ s, file }: { s: Statement; file: string | null }) {
  return (
    <div className="pb-4 text-sm text-black">
      <dl className="max-w-xl">{statementTotals(s).map(([k, v], i, all) => <div key={k} className={`flex justify-between gap-4 py-1 ${i === all.length - 1 ? 'border-t border-border font-bold' : ''}`}><dt>{k}</dt><dd className="whitespace-nowrap">{v}</dd></div>)}</dl>
      <ul className="mt-3 max-w-xl divide-y divide-border border-y border-border">{s.lines.map((l, i) => { const [what, cents] = statementLine(l); return <li key={i} className="flex justify-between gap-4 py-2"><span className="min-w-0">{what}<span className="block text-xs text-mid">{calendarDay(l.on)}</span></span><span className="whitespace-nowrap">{cents}</span></li> })}</ul>
      {file && <a href={file} className="mt-1 inline-flex min-h-11 items-center font-semibold text-brand-dark underline underline-offset-4">{STATEMENT_COPY.file}</a>}
    </div>
  )
}
