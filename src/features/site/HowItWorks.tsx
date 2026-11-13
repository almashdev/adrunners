'use client'

import { useFadeUp } from '@/features/site/hooks/useFadeUp'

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

const staggerClasses = ['stagger-1', 'stagger-2', 'stagger-3', 'stagger-4']

export function HowItWorks() {
  const headerRef = useFadeUp()

  return (
    <section id="how-it-works" className="bg-cream py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div ref={headerRef} className="fade-up">
          <span className="section-tag">Process</span>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
            Simple. Done for you. Start to finish.
          </h2>
          <div className="mt-4 h-[3px] w-12 rounded-full bg-orange" />
        </div>

        {/* Cards */}
        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <StepCard key={step.number} step={step} stagger={staggerClasses[index]} />
          ))}
        </div>
      </div>
    </section>
  )
}

function StepCard({
  step,
  stagger,
}: {
  step: { number: string; icon: string; title: string; body: string }
  stagger: string
}) {
  const ref = useFadeUp()

  return (
    <div
      ref={ref}
      className={`fade-up ${stagger} card-hover group relative overflow-hidden rounded-2xl border border-border bg-white p-8 cursor-default`}
    >
      {/* Large step number — decorative */}
      <span
        className="step-number pointer-events-none absolute -right-3 -top-5 select-none text-7xl font-extrabold text-orange-light/80 transition-all duration-300 group-hover:text-orange-light"
        aria-hidden="true"
      >
        {step.number}
      </span>

      {/* Orange accent line at top on hover */}
      <div className="absolute inset-x-0 top-0 h-[3px] rounded-t-2xl bg-orange opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

      {/* Icon */}
      <div className="relative z-10 mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-light text-2xl transition-transform duration-200 group-hover:scale-110">
        {step.icon}
      </div>

      {/* Title */}
      <h3 className="relative z-10 font-display text-[1.05rem] font-bold leading-snug text-black">
        {step.title}
      </h3>

      {/* Body */}
      <p className="relative z-10 mt-2.5 text-sm leading-relaxed text-mid">
        {step.body}
      </p>
    </div>
  )
}
