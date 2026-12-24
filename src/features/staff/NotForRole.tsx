import Link from 'next/link'
import { Empty, Title } from './ui'

/** A page this role may not read (the database refuses it too): says who does, and leads back. */
export const NotForRole = ({ title, who }: { title: string; who: string }) => (
  <><Title>{title}</Title><Empty>This page is for {who}. Ask them, or an Admin. <Link href="/staff" className="font-semibold text-brand-dark underline underline-offset-2">Back to Overview</Link></Empty></>)
