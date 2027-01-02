'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { clientIp } from '@/lib/identity';
import { bookCall, cancelCall, type CallSaid } from '../calls';

// The form of a private call page: pick or change the time, or cancel. The long link is the key.
export async function callAction(_p: CallSaid, f: FormData): Promise<CallSaid> {
  const token = String(f.get('token') ?? ''), ip = clientIp(await headers());
  const r = f.get('do') === 'cancel' ? await cancelCall(token, ip) : await bookCall(token, { at: f.get('at'), phone: f.get('phone'), about: f.get('about') }, ip);
  revalidatePath(`/call/${token}`);
  return r;
}
