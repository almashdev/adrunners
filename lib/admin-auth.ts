import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

export async function requireAdminCookie(): Promise<NextResponse | null> {
  const cookieStore = await cookies()
  if (cookieStore.get('admin_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return null
}
