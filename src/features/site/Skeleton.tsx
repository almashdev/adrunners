// Skeleton screens shaped like the content (owner design rule: never a bare spinner). Pure markup, no script: the sweep
// is CSS (.skeleton in globals.css) and stops with reduced motion or "Pause animations".
export const Bar = ({ w = 'w-full', h = 'h-4' }: { w?: string; h?: string }) => <div aria-hidden="true" className={`skeleton ${w} ${h}`} />

/** A page title and a line of text. */
export const SkeletonTitle = () => (<div className="mb-6 space-y-3"><Bar w="w-56" h="h-8" /><Bar w="w-full max-w-md" /></div>)

/** A list of cards (rows of text), as many as asked. */
export const SkeletonCards = ({ n = 4 }: { n?: number }) => (
  <ul className="space-y-3">{Array.from({ length: n }, (_, i) => (
    <li key={i} className="rounded-xl border border-border bg-white p-5"><Bar w="w-2/5" h="h-5" /><div className="mt-3 space-y-2"><Bar /><Bar w="w-4/5" /></div></li>))}</ul>
)

/** A table: a header row and rows of cells. */
export const SkeletonTable = ({ rows = 6, cols = 4 }: { rows?: number; cols?: number }) => (
  <div className="rounded-xl border border-border bg-white p-4"><div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
    {Array.from({ length: cols * (rows + 1) }, (_, i) => <Bar key={i} h={i < cols ? 'h-3' : 'h-4'} />)}</div></div>
)

/** The wrapper every loading.tsx uses: announces that content is on its way, once, to screen readers. */
export const Loading = ({ label = 'Loading', children }: { label?: string; children: React.ReactNode }) => (<div role="status" aria-busy="true" aria-live="polite"><span className="sr-only">{label}</span>{children}</div>)
