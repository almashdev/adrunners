import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import AdminNav from './AdminNav'

export const metadata = { title: 'Admin | AdRunners' }

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Login page is exempted — middleware handles redirect
  return (
    <div className="min-h-screen bg-cream">
      <AdminNav />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  )
}
