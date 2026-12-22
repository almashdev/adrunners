import type { LensDevice } from '@almash/kit/lens/model';

// What app.lens_read('lens_overview') returns, for the native app's Lens screen (REQ-112).
export interface LensOverview {
  totals: { views: number; sessions: number; rage: number; dead: number; avg_depth: number };
  pages: Array<{ path: string; device: LensDevice; views: number; rage: number; dead: number }>;
  channels: Array<{ channel: string; group: string; sessions: number }>;
}
