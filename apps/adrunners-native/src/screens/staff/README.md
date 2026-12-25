# Staff screens (REQ-094)

Shared by staff-core, staff-sales and staff-ops. Server: `src/server/mobile/staff.ts`, routes: `src/features/mobile/routes-staff.ts`.

## Sign-in and the token
- `StaffSignIn` opens the phone's own browser at `/sso/start?app=1&challenge=<S256>`. The hub signs the person in with two steps.
  The site sends the browser to `/app/staff-callback?code=...`, a link the app owns; `src/browser-signin.ts` (shared with the advertiser's Almash login) trades code and verifier for a staff token.
- The token is in the Keychain or Keystore under `adrunners.staff.token`, apart from the advertiser token. It lasts 12 hours and
  ends at sign-out, when an Admin switches the person off, or when the hub says the person is no longer active.

## What to import
```ts
import { staffApi, staffMe, staffSignOut } from './session';    // typed calls with the staff token
import { StaffGate } from './StaffGate';     // wrap every staff screen: sign-in, Admin-only guard
import { StaffList } from './StaffList';     // pull to refresh, search, New and Filter, newest first, live every 20 s
import { StaffDetail } from './StaffDetail'; // sections of rows, actions with a confirm sheet
import { StaffForm } from './StaffForm';     // text, textarea, money, number, date, select, switch, email, phone
import { StaffBadge } from './StaffBadge';   // the site's status words and tones
import { useLive } from './live';            // poll topic versions while the screen is open
import { dollars, day, when, statusWord } from './words';
```

## Calls
- `staffApi.read<T>(name, p)`: one door read by name (`STAFF_READS` in routes-staff.ts lists them, with admin_read or staff_read).
- `staffApi.act(name, p)`: one write by the site's action name (`ACTIONS` in `src/server/staff-act.ts`, plus refund_ask,
  refund_decide, bank_lines_add, notify_save, terms_accept, release_seen_mark). The answer carries the site's own words.
  For setting_set, send `kind` ('string', 'number', 'boolean' or 'object' for a list or group, as JSON text) as the site's form sends `_kind`.
- `staffApi.me()`, `staffApi.home()`, `staffApi.live()`. The database decides who may do what (app.door).

## Example: a list screen and a detail screen
```tsx
export function StaffLeads({ path }: RouteProps) {
  return <StaffGate path={path}>{() => (
    <StaffList<Lead> title="Leads" load={() => staffApi.read<Lead[]>('leads')} rowKey={(l) => l.id} topics={['leads']}
      row={(l) => ({ title: l.name, detail: l.email, status: l.status, trailing: when(l.created_at) })}
      filters={[{ id: 'new', label: 'New', test: (l) => l.status === 'new' }]}
      onOpen={(l) => go(`/staff/leads?id=${l.id}`)} empty={{ title: 'No leads yet' }} />
  )}</StaffGate>;
}

<StaffDetail title={b.number} status={b.status} onChanged={reload}
  sections={[{ title: 'Slot', rows: [['Area', b.area], ['Run', day(b.run_date)], ['Quote', dollars(b.quote_cents)]] }]}
  actions={[{ label: 'Cancel this slot', name: 'booking_move', p: { id: b.id, to: 'cancelled' }, confirm: 'The advertiser is told.' }]} />

<StaffForm action="todo_add" send="Add" fields={[{ name: 'title', label: 'Title', required: true }, { name: 'due', label: 'Due', kind: 'date' }]} onDone={reload} />
```

## Rules
- Register each screen by file name in `index.ts` and map its routes in `parity/<area>.json`.
- Use the site's words. Pure logic goes in a `.ts` file with a test in `staff.test.ts` style (`npm test` runs `src/screens/*/*.test.ts`).
