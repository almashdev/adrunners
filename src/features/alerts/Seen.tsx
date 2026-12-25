'use client'

import { useEffect, type MouseEvent, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { alertsSeen } from '@/server/actions/alerts-seen'

/** Opening the page an alert points at reads that alert, and the menu's number drops at once (0109). */
export function PageSeen() {
  const router = useRouter(), path = usePathname(), query = useSearchParams().toString()
  useEffect(() => {
    void alertsSeen([], query ? `${path}?${query}` : path).then((n) => { if (n) router.refresh() })
  }, [path, query, router])
  return null
}

/** Opening a card of the alerts list reads every alert in it. `cards` is in the order the list draws them. */
export function OpenedSeen({ cards, children }: { cards: string[][]; children: ReactNode }) {
  const router = useRouter()
  function opened(e: MouseEvent<HTMLDivElement>) {
    const card = (e.target as HTMLElement).closest('a.akal-title')?.closest('li.is-unread')
    if (!card?.parentElement) return
    const ids = cards[Array.prototype.indexOf.call(card.parentElement.children, card)]
    if (ids) void alertsSeen(ids).then((n) => { if (n) router.refresh() })
  }
  return <div onClickCapture={opened}>{children}</div>
}
