'use client'
import { usePathname } from 'next/navigation'
import { ChatWidget } from '@almash/kit/chat/widget'
import { chatLines } from './chat-lines'

/** The live chat of the public pages: it knows the page it is on, and says a line about it. */
export function PublicChat({ emailOnly }: { emailOnly: boolean }) {
  return <ChatWidget brand="AdRunners" endpoint="/api/chat" storageKey="adr_chat" placeholder="Write a message" emailOnly={emailOnly} page={usePathname() ?? '/'} nudges={chatLines} />
}
