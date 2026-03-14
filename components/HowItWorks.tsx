'use client'

import { useFadeUp } from '@/hooks/useFadeUp'

const steps = [
  {
    number: '01',
    icon: '🗺️',
    title: 'Choose Your Campaign',
    body: 'Pick target neighbourhoods and campaign size. We lock your industry slot so no competitor appears in the same drop.',
  },
  {
    number: '02',
    icon: '🎨',
    title: 'We Print Your Door Hangers',
    body: 'Full-colour printing on heavy stock. You supply the design or we can help. Fast turnaround, no middleman vendor.',
  },
  {
    number: '03',
    icon: '🚶',
    title: 'We Distribute Them',
    body: "Our team walks targeted streets and places your hanger on every qualifying door. You don't lift a finger.",
  },
  {
    number: '04',
    icon: '📞',
    title: 'You Get More Leads',
    body: 'Your phone rings. Physical advertising reaches households that digital ads miss entirely.',
  },
]

export function HowItWorks() {
  const headerRef = useFadeUp()

  return (
    <section id="how-it-works" className="bg-cream py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div ref={headerRef} className="fade-up">
          <span className="text-sm font-medium uppercase tracking-wide text-mid">
            Process
          </span>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-black sm:text-4xl">
            Simple. Done for you. Start to finish.
          </h2>
          <div className="mt-4 h-[3px] w-12 bg-orange" />
        </div>

        {/* Cards */}
        <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step) => (
            <StepCard key={step.number} step={step} />
          ))}
        </div>
      </div>
    </section>
  )
}

function StepCard({
  step,
}: {
  step: { number: string; icon: string; title: string; body: string }
}) {
  const ref = useFadeUp()

  return (
    <div
      ref={ref}
      className="fade-up group relative overflow-hidden rounded-xl border border-border bg-white p-8 transition-all hover:-translate-y-1 hover:shadow-xl"
    >
      {/* Large step number */}
      <span className="absolute -right-2 -top-4 font-display text-6xl font-extrabold text-orange-light">
        {step.number}
      </span>

      {/* Icon */}
      <div className="relative z-10 mb-4 text-3xl">{step.icon}</div>

      {/* Title */}
      <h3 className="relative z-10 font-display text-lg font-bold text-black">
        {step.title}
      </h3>

      {/* Body */}
      <p className="relative z-10 mt-2 text-sm leading-relaxed text-mid">
        {step.body}
      </p>
    </div>
  )
}
