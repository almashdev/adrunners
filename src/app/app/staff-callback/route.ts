import { appReturnPage } from '@/server/app-return-page';

// The staff sign-in's return to the app (https://<site>/app/staff-callback?code=...).
export const dynamic = 'force-dynamic';
export const GET = (): Response => appReturnPage({ href: '/staff', label: 'Sign in on the website instead' });
