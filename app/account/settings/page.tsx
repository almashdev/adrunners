import { createClient, createServiceClient } from '@/lib/supabase/server'
import SettingsForm from './SettingsForm'

export default async function AccountSettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const service = createServiceClient()
  const { data: client } = await service
    .from('adrunners_clients')
    .select('*')
    .eq('email', user!.email!)
    .single()

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Account Settings</h1>
      <div className="max-w-lg">
        <div className="mb-4 rounded-lg bg-cream px-4 py-3 text-sm text-mid">
          Signed in as <strong className="text-black">{user!.email}</strong>
        </div>
        <SettingsForm client={client} />
      </div>
    </div>
  )
}
