'use server';

import { redirect } from 'next/navigation';
import { greetingForm } from '@almash/kit/greetings/model';
import { DbFailure } from '../db';
import { door, requireStaff } from '../staff';

/** Admin: the gift, or one holiday's words and day. The door lets an Admin in only and writes the audit log. */
export async function saveGreeting(form: FormData): Promise<void> {
  const staff = await requireStaff('/staff/promos?tab=greetings');
  let said = 'saved';
  try { await door(staff, 'admin_do', 'greeting_save', greetingForm(form)); }
  catch (e) { said = e instanceof DbFailure && e.code === '22023' ? 'day' : 'no'; }
  redirect(`/staff/promos?tab=greetings&said=${said}`);
}
