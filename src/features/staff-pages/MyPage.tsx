'use client'

import { startTransition, useActionState, type FormEvent, type ReactNode } from 'react'
import { PersonalPageEditor } from '@almash/kit/personal-page'
import type { PageItem } from '@almash/kit/personal-page/model'
import { PlanPicker } from '@almash/kit/plans'
import type { PlanData } from '@almash/kit/plans/model'
import { ADDRESS_SOON } from '@/lib/site-types'
import { sbtn2 } from '@/features/staff/styles'
import { myPageAction, type PageState } from '@/server/actions/staff-pages'
import { cardsNote, ITEMS_TITLE, WORDS, type MyPage } from './model'

const start: PageState = { ok: true, message: '' }

/** The forms inside are sent from here, so React does not clear them: a refused save keeps what was typed, and a kept one is drawn
 *  again from what was saved. */
function Sent({ children }: { children: (run: (f: FormData) => void, message: { ok: boolean; text: string } | null) => ReactNode }) {
  const [s, run, busy] = useActionState(myPageAction, start)
  return (
    <div key={s.at ?? 0} className="adr-pages" aria-busy={busy} onSubmit={(e: FormEvent<HTMLDivElement>) => {
      e.preventDefault()
      const data = new FormData(e.target as HTMLFormElement)
      if (!busy) startTransition(() => run(data))
    }}>
      {children(run, s.message ? { ok: s.ok, text: s.message } : null)}
    </div>
  )
}

/** `origin` is empty while our web address is being set up: the page then shows its path only, and the line says why. */
export function MyPageEditor({ me, origin, choices, cname, photo }: { me: MyPage; origin: string; choices: PageItem[]; cname: string; photo: string | null }) {
  return (
    <Sent>{(run, message) => (
      <>
        {!origin && <p role="note" data-testid="address-soon" className="mb-4 rounded-xl border border-border bg-cream p-4 text-sm text-black">{ADDRESS_SOON}</p>}
        {photo && <div className="mb-5 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- the person's own photo, served by this site after a check */}
          <img src={photo} alt="Your photo now" width={64} height={64} className="size-16 rounded-full object-cover" />
          <form action={run}><input type="hidden" name="do" value="photo_off" /><button className={`${sbtn2} min-h-[44px]`}>Remove the photo</button></form>
        </div>}
        <PersonalPageEditor mine={me.mine} origin={origin} name={me.name} choices={choices} itemsTitle={ITEMS_TITLE} action={run} cnameTarget={cname} upgradeHref="#plan" message={message} />
      </>
    )}</Sent>
  )
}

/** Free and Pro. With cards off nothing that needs a card is offered, and the page says so. */
export function MyPlan({ plan, cards }: { plan: PlanData; cards: boolean }) {
  const note = cardsNote(plan, cards)
  return (
    <div className={!cards && plan.subscription?.status === 'past_due' ? 'adr-nopay' : undefined}>
      {note && <p role="note" data-testid="cards-off" className="mb-4 rounded-xl border border-border bg-cream p-4 text-sm text-black">{note}</p>}
      <Sent>{(run, message) => <PlanPicker d={cards ? plan : { ...plan, on: false }} action={run} words={WORDS} message={message} taxNote="HST is in the price." />}</Sent>
    </div>
  )
}
