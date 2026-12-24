import 'server-only';
import { cache } from 'react';
import { clearSharedReads, sharedRead } from '@almash/kit/db';
import type { SiteData } from '@/lib/site-types';
import { rpc } from './db';

// The public site's data: one database call, shared by every visitor for five minutes, and the last good answer is
// served for up to a day when the database is busy (kit sharedRead). Pages that sell slots ask for it fresh.
// A staff save clears it (server/staff.ts, door); a change that does not come through the door (a new shared number from
// the hub, a new map) calls siteDataChanged.
export const siteDataChanged = clearSharedReads;
export const siteData = cache((): Promise<SiteData> => sharedRead('site_data', () => rpc<SiteData>('site_data')));
export const siteDataFresh = cache((): Promise<SiteData> => rpc<SiteData>('site_data'));
