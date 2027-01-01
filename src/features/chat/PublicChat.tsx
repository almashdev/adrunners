'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChatWidget } from '@almash/kit/chat/widget'
import { CHAT_KEY, onChatEnd } from './chat-key'
import { chatLines } from './chat-lines'

/** The live chat of the public pages: it knows the page it is on, and says a line about it. */
export function PublicChat({ emailOnly }: { emailOnly: boolean }) {
  const [person, next] = useState(0)   // signed out: an empty chat for the next person
  useEffect(() => onChatEnd(() => next((n) => n + 1)), [])
  return <ChatWidget key={person} brand="AdRunners" endpoint="/api/chat" storageKey={CHAT_KEY} placeholder="Write a message" emailOnly={emailOnly} page={usePathname() ?? '/'} nudges={chatLines} />
}
