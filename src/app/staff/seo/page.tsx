import Link from 'next/link'
import { rewriteReasonText } from '@almash/kit/seo'
import { Act } from '@/features/staff/Act'
import { sbtn } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Panel, Table, td, Title, when } from '@/features/staff/ui'
import { gscConfig } from '@/integrations/search'
import { ORIGIN } from '@/lib/seo'
import { door, requireStaff } from '@/server/staff'

interface Seo { link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; sitemap_error: string | null; inspected_last: number }
  vault: boolean
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>
  queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>
  coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>
  rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }>
  indexable: number; search_pages: { terms_on: number; terms_all: number }
  indexnow: { on: boolean; sent: number; runs: Array<{ at: string; urls: number; ok: boolean; status: number | null; note: string | null }> } }
const pct = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`)
const pos = (n: number | null) => (n === null ? '' : Number(n).toFixed(1))
const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' }

// SEO for staff: Search Console figures (read once a day by the site itself), index coverage, IndexNow, and the pages
// worth writing again. Every role reads it; an Admin connects and disconnects Google.
export default async function SeoPage({ searchParams }: { searchParams: Promise<{ gsc?: string }> }) {
  const [staff, q] = await Promise.all([requireStaff('/staff/seo'), searchParams])
  const s = await door<Seo>(staff, 'staff_read', 'seo')
  const admin = staff.role === 'admin'
  const keys = !!gscConfig(ORIGIN).keys
  const connected = s.link.status === 'connected'
  return (
    <>
      <Live topics={['seo']} />
      <Title sub={`${s.indexable} pages are open to search engines. ${s.search_pages.terms_on} of ${s.search_pages.terms_all} search services are switched on.`}>SEO</Title>
      <p className="-mt-3 mb-5 text-sm"><Link href="/staff/places" className="font-semibold text-brand-dark underline underline-offset-2">Places behind the search pages</Link></p>
      {q.gsc === 'ok' && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900">Google Search Console is connected. The first figures arrive within a day.</p>}
      {q.gsc && q.gsc !== 'ok' && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">{q.gsc === 'scope' ? 'Google did not get permission to read Search Console. Connect again and leave the Search Console box ticked.' : q.gsc === 'vault' ? 'The token could not be stored. The database vault is not available.' : 'Google did not finish the connection. Try again.'}</p>}
      <div className="space-y-5">
        <Panel title="Google Search Console">
          {connected ? (
            <>
              <dl className="grid gap-4 sm:grid-cols-4" data-testid="gsc-totals">
                {[['Clicks', s.link.clicks.toLocaleString('en-CA')], ['Shown', s.link.impressions.toLocaleString('en-CA')], ['Click rate', pct(s.link.ctr)], ['Average position', pos(s.link.position)]].map(([k, v]) => <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-mid">{k}</dt><dd className="font-display text-2xl font-extrabold text-black">{v || '0'}</dd></div>)}
              </dl>
              <p className="mt-3 text-sm text-mid">{s.link.property ?? 'Property not picked yet'}, connected as {s.link.account_email ?? 'a Google account'}. {s.link.last_sync_at ? `Last read ${when(s.link.last_sync_at)}, for ${s.link.window_start} to ${s.link.window_end}.` : 'Not read yet: the first read happens within an hour.'} {s.link.sitemap_at ? `Sitemap sent ${when(s.link.sitemap_at).replace(/\.$/, '')}.` : ''}</p>
              {s.link.last_error && <p className="mt-2 text-sm font-semibold text-red-700">{s.link.last_error}</p>}
              {admin && <Act action="gsc_disconnect" label="Disconnect Google" quiet className="mt-3" />}
            </>
          ) : (
            <>
              <p className="text-sm text-mid">{s.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'}</p>
              {s.link.last_error && <p className="mt-2 text-sm font-semibold text-red-700">{s.link.last_error}</p>}
              {admin && keys && s.vault && <form action="/staff/seo/connect" method="post" className="mt-3"><button type="submit" className={sbtn}>Connect Google Search Console</button></form>}
              {admin && !keys && <p className="mt-2 text-sm text-mid">Owner step: add the Google client id and secret to the server (docs/handoff/OWNER_STEPS.md). The Connect button appears here after that.</p>}
              {admin && keys && !s.vault && <p className="mt-2 text-sm text-mid">The database vault is not available here, so the token cannot be stored. It is available on the Almash server.</p>}
              {!admin && <p className="mt-2 text-sm text-mid">An Admin connects Google.</p>}
            </>)}
        </Panel>
        <Panel title="Index coverage">
          {Object.keys(s.coverage).length === 0 ? <p className="text-sm text-mid">No page inspected yet. A few pages are inspected each day once Google is connected.</p> : (
            <ul className="flex flex-wrap gap-3 text-sm">{Object.entries(s.coverage).map(([b, n]) => <li key={b} className="rounded-lg bg-cream px-3 py-2"><span className="font-semibold text-black">{n}</span> <span className="text-mid">{BUCKET[b] ?? b}</span></li>)}</ul>)}
          {s.not_indexed.length > 0 && <div className="mt-4"><Table head={['Page', 'Google says', 'Checked']}>{s.not_indexed.map((p) => <tr key={p.path}><td className={td}><Link href={p.path} className="underline">{p.path}</Link></td><td className={td}>{p.state}</td><td className={td}>{when(p.inspected_at)}</td></tr>)}</Table></div>}
        </Panel>
        <Panel title="IndexNow">
          <p className="text-sm text-mid" data-testid="indexnow">{s.indexnow.on ? 'On.' : 'Off in Settings.'} {s.indexnow.sent} pages sent so far. New and changed pages of the sitemap are sent within the hour. Bing and the other IndexNow search engines read them.</p>
          {s.indexnow.runs.length > 0 && <div className="mt-3"><Table head={['When', 'Pages', 'Result']}>{s.indexnow.runs.map((r, i) => <tr key={i}><td className={td}>{when(r.at)}</td><td className={td}>{r.urls}</td><td className={td}>{r.ok ? 'Taken' : `Not taken${r.note ? `: ${r.note}` : ''}`}</td></tr>)}</Table></div>}
        </Panel>
        <Panel title="Top pages">
          {s.pages.length === 0 ? <p className="text-sm text-mid">No figures yet.</p> : <Table head={['Page', 'Clicks', 'Shown', 'Click rate', 'Position']}>{s.pages.map((p) => <tr key={p.path}><td className={td}><Link href={p.path} className="underline">{p.path}</Link></td><td className={td}>{p.clicks}</td><td className={td}>{p.impressions}</td><td className={td}>{pct(p.ctr)}</td><td className={td}>{pos(p.position)}</td></tr>)}</Table>}
        </Panel>
        <Panel title="Top searches">
          {s.queries.length === 0 ? <p className="text-sm text-mid">No figures yet.</p> : <Table head={['Search', 'Page', 'Clicks', 'Shown', 'Position']}>{s.queries.map((p, i) => <tr key={i}><td className={td}>{p.query}</td><td className={td}>{p.page}</td><td className={td}>{p.clicks}</td><td className={td}>{p.impressions}</td><td className={td}>{pos(p.position)}</td></tr>)}</Table>}
        </Panel>
        <Panel title="Pages worth writing again">
          {s.rewrite.length === 0 ? <p className="text-sm text-mid">None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked.</p> : <Table head={['Page', 'Why', 'Shown', 'Position', 'Searches']}>{s.rewrite.map((p) => <tr key={p.path}><td className={td}><Link href={p.path} className="underline">{p.path}</Link></td><td className={td}>{rewriteReasonText(p.reason)}</td><td className={td}>{p.impressions}</td><td className={td}>{pos(p.position)}</td><td className={td}>{p.queries.map((x) => x.query).join(', ')}</td></tr>)}</Table>}
        </Panel>
      </div>
    </>
  )
}
