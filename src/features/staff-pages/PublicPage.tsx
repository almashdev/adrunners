'use client'

import { useActionState, useCallback, useState } from 'react'
import { PersonalPage } from '@almash/kit/personal-page'
import type { PageItem, PersonalPageData } from '@almash/kit/personal-page/model'
import { Trap, Turnstile } from '@/features/site/forms'
import { writeToPage, type WriteState } from '@/server/actions/staff-pages'
import { ITEMS_TITLE } from './model'

const start: WriteState = { sent: false, error: null, values: {} }

/** A sales person's page with its form. A message that is refused keeps what was typed. `stamp` is set on an own domain, where the
 *  bot check of this site cannot run. */
export function PublicPage({ page, items, photo, home, stamp }: { page: PersonalPageData; items: PageItem[]; photo: string | null; home: string; stamp?: string }) {
  const [s, run] = useActionState(writeToPage, start)
  const [trap, setTrap] = useState(''), [bot, setBot] = useState('')
  const onToken = useCallback((t: string) => setBot(t), [])
  return (
    <div className="adr-pages">
      <PersonalPage page={page} items={items} photo={photo} brand="AdRunners" brandHref={home} itemsTitle={ITEMS_TITLE} action={run} sent={s.sent} error={s.error} values={s.values}>
        <div className="relative"><Trap value={trap} onChange={setTrap} /></div>
        {stamp ? <input type="hidden" name="stamp" value={stamp} /> : <><Turnstile key={s.at ?? 0} onToken={onToken} /><input type="hidden" name="turnstile" value={bot} /></>}
        <p className="akpp-hint">We use this to answer you. See our <a href={`${home.startsWith('http') ? new URL(home).origin : ''}/privacy`}>privacy policy</a>.</p>
      </PersonalPage>
    </div>
  )
}
