import { Icon } from './icons'
import { VALUE_ITEMS as items } from './home-copy'

export function ValueStrip() {
  return (
    <section className="overflow-hidden bg-brand-dark py-3.5" aria-hidden="true">
      <div className="ticker flex w-max whitespace-nowrap">
        {[0, 1].map((k) => <div key={k} className="flex shrink-0">{items.map((item) => (
          <span key={item} className="flex items-center gap-2.5 px-5 font-display text-sm font-bold text-white sm:px-7 sm:text-base"><Icon name="check" className="h-4 w-4 text-white/75" />{item}</span>))}</div>)}
      </div>
    </section>
  )
}
