import type { ReactNode } from 'react'

export function Legal({ updated, sections }: { updated: string; sections: Array<{ title: string; body: ReactNode; id?: string }> }) {
  return (
    <div className="max-w-3xl">
      <p className="text-sm text-mid">Last updated {updated}.</p>
      {sections.map((s) => (
        <section key={s.title} id={s.id} className="mt-8 scroll-mt-24">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-black">{s.title}</h2>
          <div className="mt-3 space-y-3 leading-relaxed text-mid">{s.body}</div>
        </section>
      ))}
    </div>
  )
}
