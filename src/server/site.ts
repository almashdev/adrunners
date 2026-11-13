import 'server-only';
import { cache } from 'react';
import { sharedRead } from '@almash/kit/db';
import type { SiteData } from '@/lib/site-types';
import { rpc } from './db';

// The public site's data: one database call, shared by every visitor for five minutes, and the last good answer is
// served for up to a day when the database is busy (kit sharedRead). Pages that sell slots ask for it fresh.
// The generation lives on globalThis because route handlers and pages can hold separate copies of a module: bumping
// it (a new shared number from the hub) makes the next page view read again, in every part of the server.
const G = globalThis as { __adrSiteGen?: number };
export const siteDataChanged = () => { G.__adrSiteGen = (G.__adrSiteGen ?? 0) + 1; };
export const siteData = cache((): Promise<SiteData> => sharedRead(`site_data:${G.__adrSiteGen ?? 0}`, () => rpc<SiteData>('site_data')));
export const siteDataFresh = cache((): Promise<SiteData> => rpc<SiteData>('site_data'));
