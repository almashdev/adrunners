// The shell's rules without React (shell-logic.test.ts).
type P = { id: string; role: string; tabs: Array<{ id: string }> };
/** The tab to show: the one asked for when the portal has it, else its first. */
export const tabOf = <T extends P>(portal: T, id: string | undefined): T['tabs'][number] | undefined => portal.tabs.find((t) => t.id === id) ?? portal.tabs[0];
/** The portal of a role that is new since last time (someone just signed in), or null. */
export const gained = (before: string[], now: string[], portals: P[]): string | null => portals.find((p) => now.includes(p.role) && !before.includes(p.role))?.id ?? null;
