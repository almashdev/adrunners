import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { NotForRole } from '@/features/staff/NotForRole'
import { Empty, Panel, Records, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Supplier { id: string; name: string; contact_name: string | null; email: string; phone: string | null; price_notes: string | null; charges_hst: boolean; terms_days: number; status: string; open_orders: number; orders: number; late: number }
const lbl = 'mb-1 block text-xs font-semibold text-mid'

function Fields({ s }: { s?: Supplier }) {
  const k = s?.id ?? 'new'
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className={lbl} htmlFor={`n_${k}`}>Shop name</label><input id={`n_${k}`} name="name" required maxLength={120} defaultValue={s?.name} className={sinput} /></div>
      <div><label className={lbl} htmlFor={`c_${k}`}>Contact person</label><input id={`c_${k}`} name="contact_name" maxLength={120} defaultValue={s?.contact_name ?? ''} className={sinput} /></div>
      <div><label className={lbl} htmlFor={`e_${k}`}>Email for orders</label><input id={`e_${k}`} name="email" type="email" required defaultValue={s?.email} className={sinput} /></div>
      <div><label className={lbl} htmlFor={`p_${k}`}>Phone</label><input id={`p_${k}`} name="phone" type="tel" maxLength={40} defaultValue={s?.phone ?? ''} className={sinput} /></div>
      <div><label className={lbl} htmlFor={`t_${k}`}>Days to pay a bill</label><input id={`t_${k}`} name="terms_days" type="number" min={0} max={120} defaultValue={s?.terms_days ?? 30} className={sinput} /></div>
      <div><label className={lbl} htmlFor={`h_${k}`}>HST on their bills</label><select id={`h_${k}`} name="charges_hst" defaultValue={s ? String(s.charges_hst) : 'true'} className={sinput}><option value="true">They charge HST</option><option value="false">No HST</option></select></div>
      <div className="sm:col-span-2"><label className={lbl} htmlFor={`o_${k}`}>Price notes (only staff see them)</label><textarea id={`o_${k}`} name="price_notes" rows={3} maxLength={4000} defaultValue={s?.price_notes ?? ''} className={`${sinput} py-2`} /></div>
      {s && <div><label className={lbl} htmlFor={`s_${k}`}>Status</label><select id={`s_${k}`} name="status" defaultValue={s.status} className={sinput}><option value="active">We use them</option><option value="ended">We stopped using them</option></select></div>}
    </div>
  )
}

export default async function PrintPartners() {
  const staff = await requireStaff('/staff/print/partners')
  if (staff.role === 'sales') return <NotForRole title="Print partners" who="Operations and Finance" />
  const rows = await door<Supplier[]>(staff, 'staff_read', 'suppliers'), canEdit = staff.role !== 'finance'
  return (
    <>
      <Title sub="The shops that print our runs. Each order goes to them by email with a private link.">Print partners</Title>
      {rows.length === 0 && <div className="mb-5"><Empty>No printer yet. {canEdit ? 'Add your first one below, then make a print order from a run.' : 'Operations adds the first one.'}</Empty></div>}
      <Records id="print-partners" className="space-y-3">
        {rows.map((s) => (
          <li key={s.id} className="rounded-xl border border-border bg-white p-4" data-testid="supplier">
            <p className="font-display text-lg font-bold text-black">{s.name}{s.status === 'ended' && <span className="ml-2 text-sm font-semibold text-mid">Not used any more</span>}</p>
            <p className="text-sm text-mid">{[s.contact_name, s.email, s.phone].filter(Boolean).join(', ')}</p>
            <p className="mt-1 text-sm text-black">{s.orders} {s.orders === 1 ? 'order' : 'orders'}, {s.open_orders} open{s.late ? `, ${s.late} late` : ''}. Paid within {s.terms_days} days.</p>
            {s.price_notes && <p className="mt-2 whitespace-pre-wrap text-sm text-mid">{s.price_notes}</p>}
            {canEdit && <details className="mt-2"><summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold text-brand-dark">Change</summary><Act action="supplier_save" hidden={{ id: s.id }} label="Save" className="space-y-3 pt-2"><Fields s={s} /></Act></details>}
          </li>))}
      </Records>
      {canEdit && <div className="mt-5"><Panel title="Add a printer"><Act action="supplier_save" label="Add the printer" className="space-y-3"><Fields /></Act></Panel></div>}
    </>
  )
}
