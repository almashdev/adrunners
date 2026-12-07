import type { Portal } from '@almash/kit/native-app/PortalShell';

/** The staff portals (Admin, Sales, Operations, Finance), built in the staff-core slice. */
export const staffPortals = (): Portal[] => [];
/** Staff roles the phone is signed in as, read from the staff token (empty when not signed in). */
export const staffRoles = async (): Promise<string[]> => [];
