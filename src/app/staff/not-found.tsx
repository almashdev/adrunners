import Link from 'next/link'
import { sbtn } from '@/features/staff/styles'

export const metadata = { title: 'Not found' }
// A record that is gone or a mistyped address inside the portal: the menu stays, and the way back is the first page.
export default function NotFound() {
  return <><h1 className="font-display text-2xl font-extrabold tracking-tight text-black">We could not find that</h1><p className="mb-4 mt-1 text-sm text-mid">The record may be removed, or the address is mistyped. Pick a page in the menu, or search for it by name or number.</p><Link className={sbtn} href="/staff">Back to your first page</Link></>
}
