// A problem on a booked slot, in the advertiser's words: what it is called and what to do right now. Shared by the request page,
// the native app (GET /my-request/:token sends it) and the email. The names are the same as app.problem_words (0189).
export const PROBLEM_KINDS = ['missed_doors', 'damaged', 'safety', 'complaint', 'other'] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];
export const PROBLEMS: Readonly<Record<ProblemKind, { label: string; help: string }>> = {
  missed_doors: { label: 'Doors we missed', help: 'Write the street names and the door numbers you know of. We compare them with the map and the photos of your run.' },
  damaged: { label: 'Something was damaged', help: 'Take photos before anything is moved, and keep the pieces. Write where it is and what you see.' },
  safety: { label: 'A safety concern', help: 'Is anyone hurt or in danger? Call 911 first. Then write here what happened and where.' },
  complaint: { label: 'A complaint', help: 'Write what happened, where and when. A person on our team reads it.' },
  other: { label: 'Something else', help: 'Write what you need. A person on our team reads it.' }
};
export const isProblemKind = (v: unknown): v is ProblemKind => typeof v === 'string' && (PROBLEM_KINDS as readonly string[]).includes(v);
export const PROBLEM_THANKS = 'Thank you. Your report is with our team. A person reads it and writes back to you.';
export interface Problem { id: string; what: string; body: string | null; status: 'open' | 'resolved'; /** where it stands, in our words */ state?: string; answer: string | null; created_at: string; updates?: Array<{ at: string; text: string }> }
