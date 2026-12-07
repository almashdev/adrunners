import type { LegalSection, Para } from './legal-copy'

const Paragraph = ({ p }: { p: Para }) => (
  <p>{typeof p === 'string' ? p : p.map((part, i) => (typeof part === 'string' ? part : <a key={i} className="underline" href={part.href}>{part.text}</a>))}</p>
)

export function Legal({ updated, sections }: { updated: string; sections: LegalSection[] }) {
  return (
    <div className="max-w-3xl">
      <p className="text-sm text-mid">Last updated {updated}.</p>
      {sections.map((s) => (
        <section key={s.title} id={s.id} className="mt-8 scroll-mt-24">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-black">{s.title}</h2>
          <div className="mt-3 space-y-3 leading-relaxed text-mid">{s.paras.map((p, i) => <Paragraph key={i} p={p} />)}</div>
        </section>
      ))}
    </div>
  )
}
