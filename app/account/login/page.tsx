'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'

function LoginForm() {
  const searchParams = useSearchParams()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const hasError = searchParams.get('error')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/account/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? 'Failed to send link')
        return
      }
      setSent(true)
    } catch {
      setError('Network error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="font-display text-2xl font-extrabold text-black">Client Portal</h1>
          <p className="mt-1 text-sm text-mid">Sign in with your email address</p>
        </div>

        {sent ? (
          <div className="rounded-2xl border border-border bg-white p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-orange-light text-orange text-2xl">✓</div>
            <h2 className="font-display text-lg font-bold text-black">Check your email</h2>
            <p className="mt-2 text-sm text-mid">
              We sent a magic link to <strong>{email}</strong>. Click it to sign in.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-border bg-white p-8">
            {(error || hasError) && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
                {error || 'Authentication failed. Please try again.'}
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-black">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@company.com"
                className="w-full rounded-lg border border-border bg-cream px-3 py-2.5 text-sm focus:border-orange focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-black px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50"
            >
              {loading ? 'Sending...' : 'Send Magic Link'}
            </button>
            <p className="text-center text-xs text-mid">
              No password required. We&apos;ll email you a sign-in link.
            </p>
          </form>
        )}
      </div>
    </div>
  )
}

export default function AccountLoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
