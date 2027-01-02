'use client'

import { endChat } from '@/features/chat/chat-key'
import { staffUploads, uploads } from './queue'

/** Files that still wait on this device go before the person does. A browser that never answers keeps nobody signed in. */
export const dropFiles = () => Promise.race([Promise.all([uploads.signOut(), staffUploads.signOut()]), new Promise((r) => setTimeout(r, 2000))]).catch(() => undefined)

/** Every Sign out: an address to post to, or a server action. */
export function SignOutForm({ action, children }: { action: string | (() => Promise<void>); children: React.ReactNode }) {
  if (typeof action !== 'string') return <form action={async () => { endChat(); await dropFiles(); await action() }}>{children}</form>
  async function out(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    endChat()
    await dropFiles()
    form.submit()
  }
  return <form action={action} method="post" onSubmit={out}>{children}</form>
}
