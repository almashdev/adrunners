// Every screen imports its components from here; they are the kit's (build once). Only the brand tokens are AdRunners'.
import type { ReactNode } from 'react';
import { Reveal, Skeleton as KitSkeleton } from '@almash/kit/native-app/ui';

export * from '@almash/kit/native-app/ui';
export { useTheme, ThemeProvider } from '@almash/kit/native-app/theme';
/** A list row that fades in with the kit's stagger. */
export const Enter = ({ index, children }: { index: number; children: ReactNode }) => <Reveal i={index}>{children}</Reveal>;
export const Skeleton = ({ rows, lines }: { rows?: number; lines?: number }) => <KitSkeleton lines={lines ?? rows ?? 3} />;
