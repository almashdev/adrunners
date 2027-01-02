// The staff sales API (server: src/server/mobile/staff-sales.ts, routes: src/features/mobile/routes-staff-sales.ts).
// Pure TypeScript on top of the app's get and post, so it runs under node --test.
import type { AcademyAdminData, AcademyHome, AttemptResult, GuideRead, StudySection } from '@almash/kit/learn';
import type { Answer } from '../../../api.ts';

export interface Client { get: <T>(path: string) => Promise<Answer<T>>; post: <T>(path: string, body?: unknown) => Promise<Answer<T>> }
export interface ChatRow { id: string; number: string; status: string; name: string | null; email: string | null; phone: string | null; page: string | null; reason: string | null; assigned_to: string | null; last_body: string | null; unread: number; needs_reply: boolean }
export interface ChatMsg { id: number; sender: string; body: string; staff: string | null; staff_only: boolean }
export interface ChatThread { id: string; number: string; status: string; name: string | null; email: string | null; phone: string | null; page: string | null; reason: string | null; lead_ref: string | null; tastes?: Array<{ name: string; liked: boolean }>; email_stopped?: boolean; visitor_online: boolean; visitor_typing: boolean; messages: ChatMsg[] }
export interface ChatReply { ok?: boolean; error?: string; chats?: ChatRow[]; id?: string }
export interface Person { known: boolean; name: string | null; business_name: string | null; items: Array<{ kind: string; id: string; label: string; status: string; open: boolean; url: string }> }
export interface Call { say: string; id: string; thread_id: string; number: string; at: string; answered_at: string | null; ended_at: string | null; missed: boolean; live: boolean; person: Person; past: { calls: number; texts: number }; notes: Array<{ id: string; body: string; at: string; by: string }> }
export interface Calls { poll_ms: number; me: string | null; line: string; calls: Call[]; scripts: Array<{ code: string; title: string; steps: string[] }> }

export function createSalesApi({ get, post }: Client) {
  return {
    /** One kit chat staff action: inbox, thread, reply, take, release, note, typing, close, reopen. */
    chat: (body: Record<string, unknown>) => post<ChatReply & Partial<ChatThread>>('/staff/chat', body),
    /** The inbox, as the site's page asks for it: action read, do or email. */
    inbox: <T = { c?: string }>(body: Record<string, unknown>) => post<{ ok: boolean; error?: string; data?: T }>('/staff/inbox', body),
    /** Place a call on the shared line; the answer is the Almash hub phone address, opened in the phone's browser. */
    call: (kind: 'lead' | 'booking' | 'call', id: string) => post<{ url: string }>('/staff/call', { kind, id }),
    calls: () => get<Calls>('/staff/calls'),
    /** The Live map's answer, or who is on the site now ('?now=1'); the kit map asks for it itself. */
    liveMap: (query = '') => get<unknown>(`/staff/live-map${query}`),
    gate: () => get<{ gate: boolean; blocked: boolean }>('/staff/gate'),
    guide: () => get<GuideRead[]>('/staff/guide'),
    academy: () => get<AcademyHome>('/staff/academy'),
    section: (slug: string) => get<StudySection>(`/staff/academy/${encodeURIComponent(slug)}`),
    quiz: (slug: string, answers: number[]) => post<AttemptResult>('/staff/academy/quiz', { slug, answers }),
    seen: (lesson: string) => post<{ ok: boolean }>('/staff/academy/seen', { lesson }),
    setup: () => get<AcademyAdminData>('/staff/academy-setup'),
    saveSetup: (change: Record<string, string | number | boolean>) => post<{ ok: boolean }>('/staff/academy-setup', change)
  };
}
export type SalesApi = ReturnType<typeof createSalesApi>;
