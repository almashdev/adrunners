import { appReturnPage } from '@/server/app-return-page';

// The Almash login's return to the app (REQ-114, https://<site>/app/account-callback?code=... or ?error=...).
export const dynamic = 'force-dynamic';
export const GET = (): Response => appReturnPage({ href: '/sign-in', label: 'Sign in on the website instead' });
