import Link from 'next/link'
import { Act } from './Act'
import { day, Panel, Table, td, when } from './ui'

export interface OldFilesState { count: number; removed: number; last_at: string | null; rows: Array<{ id: string; kind: string; name: string; url: string; bytes: number; until: string }> }
const size = (n: number) => (n < 1_048_576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1_048_576).toFixed(1)} MB`)

/** Order files past their keep-until date (0223). The list deletes nothing by itself: an Admin confirms exactly these files. */
export function OldFiles({ d }: { d: OldFilesState }) {
  return (
    <div id="old-files" data-testid="old-files" className="scroll-mt-24">
      <Panel title="Order files past their date">
        <div className="space-y-4">
          <p className="text-sm text-mid">{d.count === 0 ? 'No file is past its date. Set how many months files are kept under Order files above. 0 keeps them for ever.' : `${d.count === 1 ? '1 file is' : `${d.count} files are`} past the date you set.${d.count > d.rows.length ? ` These are the ${d.rows.length} oldest.` : ''} They stay until you confirm.`}{d.last_at ? ` Last deleted ${when(d.last_at)}, ${d.removed} in all.` : ''}</p>
          {d.rows.length > 0 && <>
            <Table head={['File', 'Size', 'Kept until']} label="Order files past their date">{d.rows.map((x) => <tr key={x.id}><td className={td}><Link className="underline" href={x.url}>{x.name}</Link></td><td className={td}>{size(x.bytes)}</td><td className={td}>{day(x.until)}</td></tr>)}</Table>
            <Act action="files_past_remove" hidden={{ lines: d.rows.map((x) => x.id).join(',') }} label={d.rows.length === 1 ? 'Delete this file' : `Delete these ${d.rows.length} files`} className="space-y-3">
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-black"><input type="checkbox" name="sure" value="yes" required className="h-5 w-5" />I looked at the list. A deleted file cannot come back.</label>
            </Act></>}
        </div>
      </Panel>
    </div>
  )
}
