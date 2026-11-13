import 'server-only';
import { cache } from 'react';
import { sharedRead } from '@almash/kit/db';
import type { SiteData } from '@/lib/site-types';
import { rpc } from './db';

// The public site's data: one database call, shared by every visitor for five minutes, and the last good answer is
// served for up to a day when the database is busy (kit sharedRead). Pages that sell slots ask for it fresh.
export const siteData = cache((): Promise<SiteData> => sharedRead('site_data', () => rpc<SiteData>('site_data')));
export const siteDataFresh = cache((): Promise<SiteData> => rpc<SiteData>('site_data'));
